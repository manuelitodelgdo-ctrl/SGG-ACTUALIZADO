
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";

let db;
let sqlite3;
let inicializacion;

function ahora() {
    return new Date().toISOString();
}

async function iniciar() {
    if (db) return db;

    if (!inicializacion) {
        inicializacion = (async () => {
            sqlite3 = await sqlite3InitModule();

            if (!sqlite3.oo1.OpfsDb) {
                throw new Error("OPFS no está disponible para SQLite.");
            }

            db = new sqlite3.oo1.OpfsDb("/sgg.sqlite3");

            db.exec(`
                CREATE TABLE IF NOT EXISTS movimientos (
                    id TEXT PRIMARY KEY,
                    usuario TEXT NOT NULL,
                    tipo TEXT NOT NULL,
                    concepto TEXT NOT NULL,
                    monto REAL NOT NULL,
                    categoria TEXT NOT NULL,
                    fecha TEXT NOT NULL,
                    comprobante TEXT DEFAULT '',
                    eliminado INTEGER DEFAULT 0,
                    fecha_eliminacion TEXT,
                    updated_at TEXT
                );

                CREATE INDEX IF NOT EXISTS indice_usuario
                ON movimientos(usuario);
            `);

            try {
                db.exec(
                    "ALTER TABLE movimientos ADD COLUMN updated_at TEXT"
                );
            } catch (error) {
                if (!error.message.toLowerCase().includes("duplicate column")) {
                    throw error;
                }
            }

            db.exec(`
                UPDATE movimientos
                SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                WHERE updated_at IS NULL OR updated_at = '';
            `);

            return db;
        })();
    }

    return inicializacion;
}

// ========================================
// CONSULTAR MOVIMIENTOS
// ========================================

function listar(usuario) {
    return db.selectObjects(
        `SELECT * FROM movimientos
         WHERE usuario = ?
         ORDER BY rowid ASC`,
        [usuario]
    );
}

// ========================================
// INFORMES Y ESTADÍSTICAS CON SQL
// ========================================

function obtenerInformes(usuario) {
    if (!usuario || typeof usuario !== "string") {
        throw new Error("No se identificó al usuario de los informes.");
    }

    // Totales generales del usuario.
    const resumen = db.selectObjects(
        `SELECT
            COALESCE(
                SUM(CASE WHEN LOWER(tipo) = 'ingreso' THEN monto ELSE 0 END),
                0
            ) AS totalIngresos,

            COALESCE(
                SUM(CASE WHEN LOWER(tipo) = 'egreso' THEN monto ELSE 0 END),
                0
            ) AS totalEgresos,

            COUNT(*) AS cantidadMovimientos

         FROM movimientos
         WHERE usuario = ?
         AND eliminado = 0`,
        [usuario]
    )[0];

    const totalIngresos = Number(resumen.totalIngresos) || 0;
    const totalEgresos = Number(resumen.totalEgresos) || 0;

    // Egresos agrupados por categoría.
    const egresosPorCategoria = db.selectObjects(
        `SELECT
            categoria,
            SUM(monto) AS total,
            COUNT(*) AS cantidad

         FROM movimientos
         WHERE usuario = ?
         AND LOWER(tipo) = 'egreso'
         AND eliminado = 0

         GROUP BY categoria
         ORDER BY total DESC`,
        [usuario]
    ).map(item => ({
        categoria: item.categoria,
        total: Number(item.total) || 0,
        cantidad: Number(item.cantidad) || 0
    }));

    // Ingresos y egresos agrupados por mes.
    const movimientosPorMes = db.selectObjects(
        `SELECT
            SUBSTR(fecha, 1, 7) AS periodo,

            COALESCE(
                SUM(CASE WHEN LOWER(tipo) = 'ingreso' THEN monto ELSE 0 END),
                0
            ) AS ingresos,

            COALESCE(
                SUM(CASE WHEN LOWER(tipo) = 'egreso' THEN monto ELSE 0 END),
                0
            ) AS egresos,

            COUNT(*) AS cantidad

         FROM movimientos
         WHERE usuario = ?
         AND eliminado = 0

         GROUP BY SUBSTR(fecha, 1, 7)
         ORDER BY periodo ASC`,
        [usuario]
    ).map(item => ({
        periodo: item.periodo,
        ingresos: Number(item.ingresos) || 0,
        egresos: Number(item.egresos) || 0,
        cantidad: Number(item.cantidad) || 0
    }));

    return {
        totalIngresos,
        totalEgresos,
        balance: totalIngresos - totalEgresos,
        cantidadMovimientos: Number(resumen.cantidadMovimientos) || 0,
        egresosPorCategoria,
        movimientosPorMes
    };
}

// ========================================
// EXPORTAR RESPALDO INDIVIDUAL
// ========================================

function exportarUsuario(usuario) {
    if (!usuario || typeof usuario !== "string") {
        throw new Error("No se identificó al usuario del respaldo.");
    }

    const movimientos = listar(usuario);
    const temporal = new sqlite3.oo1.DB(":memory:");

    try {
        temporal.exec(`
            CREATE TABLE movimientos (
                id TEXT PRIMARY KEY,
                usuario TEXT NOT NULL,
                tipo TEXT NOT NULL,
                concepto TEXT NOT NULL,
                monto REAL NOT NULL,
                categoria TEXT NOT NULL,
                fecha TEXT NOT NULL,
                comprobante TEXT DEFAULT '',
                eliminado INTEGER DEFAULT 0,
                fecha_eliminacion TEXT,
                updated_at TEXT
            );

            CREATE INDEX indice_usuario
            ON movimientos(usuario);
        `);

        temporal.transaction(() => {
            movimientos.forEach(movimiento => {
                if (movimiento.usuario !== usuario) {
                    throw new Error(
                        "Se detectó un movimiento de otro usuario."
                    );
                }

                temporal.exec(
                    `INSERT INTO movimientos
                    (id, usuario, tipo, concepto, monto, categoria,
                     fecha, comprobante, eliminado,
                     fecha_eliminacion, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    {
                        bind: [
                            movimiento.id,
                            movimiento.usuario,
                            movimiento.tipo,
                            movimiento.concepto,
                            movimiento.monto,
                            movimiento.categoria,
                            movimiento.fecha,
                            movimiento.comprobante || "",
                            movimiento.eliminado ? 1 : 0,
                            movimiento.fecha_eliminacion || null,
                            movimiento.updated_at || ahora()
                        ]
                    }
                );
            });
        });

        const archivo = sqlite3.capi.sqlite3_js_db_export(
            temporal.pointer
        );

        if (!archivo || archivo.byteLength === 0) {
            throw new Error("No se pudo generar el archivo SQLite.");
        }

        return {
            archivo: new Uint8Array(archivo),
            total: movimientos.length
        };

    } finally {
        temporal.close();
    }
}

// ========================================
// RESTAURAR RESPALDO INDIVIDUAL
// ========================================

function restaurarUsuario(datos) {
    const usuario = datos.usuario;
    const archivo = datos.archivo;

    if (!usuario || typeof usuario !== "string") {
        throw new Error("No se identificó al usuario para restaurar.");
    }

    if (!archivo || archivo.byteLength === 0) {
        throw new Error("El archivo de respaldo está vacío.");
    }

    const temporal = new sqlite3.oo1.DB(":memory:");

    let puntero = 0;
    let memoriaTransferida = false;

    try {
        puntero = sqlite3.wasm.allocFromTypedArray(
            new Uint8Array(archivo)
        );

        const resultado = sqlite3.capi.sqlite3_deserialize(
            temporal.pointer,
            "main",
            puntero,
            archivo.byteLength,
            archivo.byteLength,
            sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
            sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE
        );

        if (resultado !== sqlite3.capi.SQLITE_OK) {
            throw new Error("No se pudo abrir el respaldo SQLite.");
        }

        memoriaTransferida = true;

        const columnas = temporal.selectObjects(
            "PRAGMA table_info(movimientos)"
        );

        const columnasNecesarias = [
            "id",
            "usuario",
            "tipo",
            "concepto",
            "monto",
            "categoria",
            "fecha",
            "comprobante",
            "eliminado",
            "fecha_eliminacion",
            "updated_at"
        ];

        for (const nombre of columnasNecesarias) {
            if (!columnas.some(columna => columna.name === nombre)) {
                throw new Error(
                    "El respaldo no contiene la estructura esperada."
                );
            }
        }

        const movimientos = temporal.selectObjects(
            "SELECT * FROM movimientos"
        );

        for (const movimiento of movimientos) {
            if (movimiento.usuario !== usuario) {
                throw new Error(
                    "El respaldo contiene datos de otro usuario."
                );
            }
        }

        db.transaction(() => {
            movimientos.forEach(movimiento => {
                db.exec(
                    `INSERT INTO movimientos
                    (id, usuario, tipo, concepto, monto, categoria,
                     fecha, comprobante, eliminado,
                     fecha_eliminacion, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

                    ON CONFLICT(id) DO UPDATE SET
                        tipo = excluded.tipo,
                        concepto = excluded.concepto,
                        monto = excluded.monto,
                        categoria = excluded.categoria,
                        fecha = excluded.fecha,
                        comprobante = excluded.comprobante,
                        eliminado = excluded.eliminado,
                        fecha_eliminacion = excluded.fecha_eliminacion,
                        updated_at = excluded.updated_at

                    WHERE movimientos.usuario = excluded.usuario
                    AND excluded.updated_at >
                        COALESCE(movimientos.updated_at, '')`,
                    {
                        bind: [
                            movimiento.id,
                            usuario,
                            movimiento.tipo,
                            movimiento.concepto,
                            movimiento.monto,
                            movimiento.categoria,
                            movimiento.fecha,
                            movimiento.comprobante || "",
                            movimiento.eliminado ? 1 : 0,
                            movimiento.fecha_eliminacion || null,
                            movimiento.updated_at || ahora()
                        ]
                    }
                );
            });
        });

        return {
            restaurados: movimientos.length
        };

    } finally {
        temporal.close();

        if (puntero && !memoriaTransferida) {
            sqlite3.wasm.dealloc(puntero);
        }
    }
}

// ========================================
// AGREGAR MOVIMIENTO
// ========================================

function agregar(datos) {
    db.exec(
        `INSERT INTO movimientos
        (id, usuario, tipo, concepto, monto, categoria, fecha,
         comprobante, eliminado, fecha_eliminacion, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)`,
        {
            bind: [
                datos.id,
                datos.usuario,
                datos.tipo,
                datos.concepto,
                datos.monto,
                datos.categoria,
                datos.fecha,
                datos.comprobante || "",
                ahora()
            ]
        }
    );

    return true;
}

// ========================================
// MODIFICAR MOVIMIENTO
// ========================================

function modificar(datos) {
    db.exec(
        `UPDATE movimientos
         SET tipo = ?,
             concepto = ?,
             monto = ?,
             categoria = ?,
             fecha = ?,
             updated_at = ?
         WHERE id = ? AND usuario = ? AND eliminado = 0`,
        {
            bind: [
                datos.tipo,
                datos.concepto,
                datos.monto,
                datos.categoria,
                datos.fecha,
                ahora(),
                datos.id,
                datos.usuario
            ]
        }
    );

    return db.changes() > 0;
}

// ========================================
// ELIMINAR LÓGICAMENTE
// ========================================

function eliminar(datos) {
    db.exec(
        `UPDATE movimientos
         SET eliminado = 1,
             fecha_eliminacion = ?,
             updated_at = ?
         WHERE id = ? AND usuario = ? AND eliminado = 0`,
        {
            bind: [
                datos.fecha_eliminacion,
                ahora(),
                datos.id,
                datos.usuario
            ]
        }
    );

    return db.changes() > 0;
}

// ========================================
// RESTAURAR MOVIMIENTO ELIMINADO
// ========================================

function restaurar(datos) {
    db.exec(
        `UPDATE movimientos
         SET eliminado = 0,
             fecha_eliminacion = NULL,
             updated_at = ?
         WHERE id = ? AND usuario = ? AND eliminado = 1`,
        {
            bind: [
                ahora(),
                datos.id,
                datos.usuario
            ]
        }
    );

    return db.changes() > 0;
}

// ========================================
// MIGRAR MOVIMIENTOS ANTIGUOS
// ========================================

function migrar(datos) {
    const usuario = datos.usuario;
    const movimientos = datos.movimientos || [];

    if (!usuario || !Array.isArray(movimientos)) {
        throw new Error("Los datos para migrar no son válidos.");
    }

    db.transaction(() => {
        movimientos.forEach(movimiento => {
            db.exec(
                `INSERT OR IGNORE INTO movimientos
                (id, usuario, tipo, concepto, monto, categoria, fecha,
                 comprobante, eliminado, fecha_eliminacion, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                {
                    bind: [
                        movimiento.id,
                        usuario,
                        movimiento.tipo || "egreso",
                        movimiento.concepto || "",
                        Number(movimiento.monto) || 0,
                        movimiento.categoria || "Otros",
                        movimiento.fecha || ahora().slice(0, 10),
                        movimiento.comprobante || "",
                        movimiento.eliminado ? 1 : 0,
                        movimiento.fechaEliminacion ||
                            movimiento.fecha_eliminacion || null,
                        movimiento.updated_at || ahora()
                    ]
                }
            );
        });
    });

    return movimientos.length;
}

// ========================================
// INCORPORAR MOVIMIENTOS DE LA NUBE
// ========================================

function mezclarNube(datos) {
    const usuario = datos.usuario;
    const movimientos = datos.movimientos || [];

    if (!usuario || !Array.isArray(movimientos)) {
        throw new Error("Los datos recibidos de la nube no son válidos.");
    }

    db.transaction(() => {
        movimientos.forEach(movimiento => {
            const fechaActualizacion = movimiento.updated_at || ahora();

            db.exec(
                `INSERT INTO movimientos
                (id, usuario, tipo, concepto, monto, categoria, fecha,
                 comprobante, eliminado, fecha_eliminacion, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

                ON CONFLICT(id) DO UPDATE SET
                    usuario = excluded.usuario,
                    tipo = excluded.tipo,
                    concepto = excluded.concepto,
                    monto = excluded.monto,
                    categoria = excluded.categoria,
                    fecha = excluded.fecha,
                    comprobante = excluded.comprobante,
                    eliminado = excluded.eliminado,
                    fecha_eliminacion = excluded.fecha_eliminacion,
                    updated_at = excluded.updated_at

                WHERE excluded.updated_at >
                    COALESCE(movimientos.updated_at, '')`,
                {
                    bind: [
                        movimiento.id,
                        usuario,
                        movimiento.tipo,
                        movimiento.concepto,
                        Number(movimiento.monto),
                        movimiento.categoria,
                        movimiento.fecha,
                        movimiento.comprobante || "",
                        movimiento.eliminado ? 1 : 0,
                        movimiento.fecha_eliminacion || null,
                        fechaActualizacion
                    ]
                }
            );
        });
    });

    return movimientos.length;
}

// ========================================
// MENSAJES DEL WORKER
// ========================================

self.onmessage = async (event) => {
    const { id, accion, datos } = event.data;

    try {
        await iniciar();

        let resultado;

        switch (accion) {
            case "iniciar":
                resultado = "SQLite y OPFS iniciados correctamente.";
                break;

            case "listar":
                resultado = listar(datos.usuario);
                break;

            case "informes":
                resultado = obtenerInformes(datos.usuario);
                break;

            case "exportarUsuario":
                resultado = exportarUsuario(datos.usuario);
                break;

            case "restaurarUsuario":
                resultado = restaurarUsuario(datos);
                break;

            case "agregar":
                resultado = agregar(datos);
                break;

            case "modificar":
                resultado = modificar(datos);
                break;

            case "eliminar":
                resultado = eliminar(datos);
                break;

            case "restaurar":
                resultado = restaurar(datos);
                break;

            case "migrar":
                resultado = migrar(datos);
                break;

            case "mezclarNube":
                resultado = mezclarNube(datos);
                break;

            default:
                throw new Error("Operación desconocida: " + accion);
        }

        self.postMessage({
            id,
            correcto: true,
            resultado
        });

    } catch (error) {
        self.postMessage({
            id,
            correcto: false,
            error: error.message
        });
    }
};
