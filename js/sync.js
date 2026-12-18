
import { supabase } from "./supabase.js";

import {
    listarMovimientos,
    mezclarMovimientosNube,
    exportarBaseUsuario,
    restaurarBaseUsuario
} from "./db.js";

let colaSincronizacion = Promise.resolve();

function normalizarFecha(fecha) {
    const valor = new Date(fecha || 0);

    if (isNaN(valor.getTime())) {
        return new Date(0).toISOString();
    }

    return valor.toISOString();
}

async function subirRespaldo(usuarioId, usuario) {
    const respaldo = await exportarBaseUsuario(usuario);

    if (!respaldo || !respaldo.archivo) {
        throw new Error("No se pudo generar el archivo de respaldo.");
    }

    const archivo = new Blob(
        [respaldo.archivo],
        { type: "application/vnd.sqlite3" }
    );

    const ruta = `${usuarioId}/sgg.sqlite`;

    const { error } = await supabase.storage
        .from("sgg-respaldos")
        .upload(ruta, archivo, {
            upsert: true,
            contentType: "application/vnd.sqlite3"
        });

    if (error) {
        throw error;
    }

    return {
        subido: true,
        movimientosIncluidos: respaldo.total,
        ruta
    };
}

async function ejecutarSincronizacion(usuarioId, usuario) {
    if (!usuarioId || !usuario) {
        throw new Error("No se identificó al usuario para sincronizar.");
    }

    // 1. Descargar los movimientos de Supabase.
    const { data: movimientosNube, error } = await supabase
        .from("movimientos_sgg")
        .select(`
            id,
            tipo,
            concepto,
            monto,
            categoria,
            fecha,
            comprobante,
            eliminado,
            fecha_eliminacion,
            updated_at
        `)
        .eq("user_id", usuarioId);

    if (error) {
        throw error;
    }

    const remotos = movimientosNube || [];

    // 2. Normalizar los datos descargados.
    const movimientosLocales = remotos.map(movimiento => ({
        ...movimiento,
        monto: Number(movimiento.monto),
        eliminado: Boolean(movimiento.eliminado),
        updated_at: normalizarFecha(movimiento.updated_at)
    }));

    // 3. Incorporar los movimientos en SQLite.
    await mezclarMovimientosNube(usuario, movimientosLocales);

    // 4. Consultar los movimientos locales.
    const locales = await listarMovimientos(usuario);

    const nubePorId = new Map(
        remotos.map(movimiento => [
            movimiento.id,
            movimiento
        ])
    );

    // 5. Detectar movimientos nuevos o modificados.
    const pendientes = locales.filter(local => {
        const remoto = nubePorId.get(local.id);

        if (!remoto) {
            return true;
        }

        const fechaLocal = Date.parse(
            normalizarFecha(local.updated_at)
        );

        const fechaRemota = Date.parse(
            normalizarFecha(remoto.updated_at)
        );

        return fechaLocal > fechaRemota;
    });

    // 6. Preparar los registros para Supabase.
    const registros = pendientes.map(local => ({
        id: local.id,
        user_id: usuarioId,
        tipo: local.tipo,
        concepto: local.concepto,
        monto: Number(local.monto),
        categoria: local.categoria,
        fecha: local.fecha,
        comprobante: local.comprobante || "",
        eliminado: Boolean(local.eliminado),
        fecha_eliminacion:
            local.fecha_eliminacion ||
            local.fechaEliminacion ||
            null,
        updated_at: normalizarFecha(local.updated_at)
    }));

    // 7. Subir los movimientos nuevos o modificados.
    if (registros.length > 0) {
        const { error: errorSubida } = await supabase
            .from("movimientos_sgg")
            .upsert(registros, {
                onConflict: "id"
            });

        if (errorSubida) {
            throw errorSubida;
        }
    }

    // 8. Crear y subir el respaldo SQLite.
    let resultadoRespaldo;

    try {
        resultadoRespaldo = await subirRespaldo(
            usuarioId,
            usuario
        );
    } catch (errorRespaldo) {
        console.error(
            "Error al subir el respaldo SQLite:",
            errorRespaldo
        );

        resultadoRespaldo = {
            subido: false,
            error: errorRespaldo.message || "Error desconocido"
        };
    }

    return {
        descargados: remotos.length,
        subidos: registros.length,
        totalLocal: locales.length,
        respaldo: resultadoRespaldo
    };
}

// Descargar y restaurar el respaldo SQLite del usuario.
async function ejecutarRestauracion(usuarioId, usuario) {
    if (!usuarioId || !usuario) {
        throw new Error("No se identificó al usuario para restaurar.");
    }

    const ruta = `${usuarioId}/sgg.sqlite`;

    // 1. Descargar el archivo desde Storage.
    const { data: archivo, error } = await supabase.storage
        .from("sgg-respaldos")
        .download(ruta);

    if (error) {
        const mensaje = (error.message || "").toLowerCase();

        if (
            error.statusCode === "404" ||
            mensaje.includes("not found") ||
            mensaje.includes("no existe")
        ) {
            return {
                restaurado: false,
                motivo: "No existe un respaldo para este usuario."
            };
        }

        throw error;
    }

    if (!archivo) {
        throw new Error("Supabase no devolvió ningún archivo de respaldo.");
    }

    // 2. Convertir el archivo descargado a ArrayBuffer.
    const datosArchivo = await archivo.arrayBuffer();

    if (datosArchivo.byteLength === 0) {
        throw new Error("El archivo de respaldo está vacío.");
    }

    // 3. Restaurar los movimientos en la base SQLite local.
    const resultado = await restaurarBaseUsuario(
        usuario,
        datosArchivo
    );

    return {
        restaurado: true,
        ruta,
        resultado
    };
}

// Evitar sincronizaciones simultáneas.
export function sincronizarMovimientos(usuarioId, usuario) {
    const tarea = colaSincronizacion.then(
        () => ejecutarSincronizacion(usuarioId, usuario),
        () => ejecutarSincronizacion(usuarioId, usuario)
    );

    colaSincronizacion = tarea.catch(() => {});

    return tarea;
}

// Descargar y restaurar el respaldo del usuario.
export function descargarYRestaurarRespaldo(usuarioId, usuario) {
    const tarea = colaSincronizacion.then(
        () => ejecutarRestauracion(usuarioId, usuario),
        () => ejecutarRestauracion(usuarioId, usuario)
    );

    colaSincronizacion = tarea.catch(() => {});

    return tarea;
}
