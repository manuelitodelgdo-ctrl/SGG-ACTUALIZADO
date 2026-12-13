
function verUsuarios() {
    console.log(obtenerUsuarios());
    alert(JSON.stringify(obtenerUsuarios()));
}

// ELEMENTOS PRINCIPALES

const auth = document.getElementById("auth");
const panel = document.getElementById("panel");
const msg = document.getElementById("msg");
const saludo = document.getElementById("saludo");
const feliz = document.getElementById("feliz");

const botonLogin = document.querySelector('button[onclick="login()"]');
const textoOriginalLogin = botonLogin.textContent.trim();

let intervaloBloqueo = null;

// USUARIOS

function obtenerUsuarios() {
    let usuarios = JSON.parse(localStorage.getItem("usuarios_sgg") || "null");

    if (!Array.isArray(usuarios)) {
        usuarios = JSON.parse(localStorage.getItem("usuarios") || "[]");
    }

    if (!Array.isArray(usuarios)) usuarios = [];

    localStorage.setItem("usuarios_sgg", JSON.stringify(usuarios));
    localStorage.setItem("usuarios", JSON.stringify(usuarios));

    return usuarios;
}

function guardarUsuarios(lista) {
    localStorage.setItem("usuarios_sgg", JSON.stringify(lista));
    localStorage.setItem("usuarios", JSON.stringify(lista));
}

// VALIDAR CONTRASEÑA

function validarRequisitos(password, prefijo) {
    const requisitos = [
        { id: prefijo + "Largo", cumple: password.length >= 8 },
        { id: prefijo + "Mayus", cumple: /[A-Z]/.test(password) },
        { id: prefijo + "Minus", cumple: /[a-z]/.test(password) },
        { id: prefijo + "Numero", cumple: /[0-9]/.test(password) },
        { id: prefijo + "Simbolo", cumple: /[^A-Za-z0-9]/.test(password) }
    ];

    requisitos.forEach(req => {
        const elemento = document.getElementById(req.id);

        if (elemento) {
            const texto = elemento.textContent.substring(2);
            elemento.innerHTML = (req.cumple ? "✔ " : "✖ ") + texto;
            elemento.style.color = req.cumple ? "green" : "red";
        }
    });

    return requisitos.every(req => req.cumple);
}

// INDICADORES DE CONTRASEÑA

const campoRegistro = document.getElementById("regPass");

if (campoRegistro) {
    campoRegistro.addEventListener("input", function () {
        validarRequisitos(this.value, "req");
    });
}

const campoRecuperacion = document.getElementById("recPass");

if (campoRecuperacion) {
    campoRecuperacion.addEventListener("input", function () {
        validarRequisitos(this.value, "rec");
    });
}

// REGISTRO

function registrar() {
    const nombre = document.getElementById("regNombre").value.trim();
    const apellido = document.getElementById("regApellido").value.trim();
    const fecha = document.getElementById("regFecha").value;
    const usuario = document.getElementById("regUsuario").value.trim();
    const correo = document.getElementById("regCorreo").value.trim();
    const password = document.getElementById("regPass").value;
    const repetir = document.getElementById("regRepetirPass").value;

    const letras = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s]+$/;

    if (!nombre || !apellido || !fecha || !usuario || !correo || !password || !repetir) {
        msg.innerHTML = "Completá todos los campos";
        return;
    }

    if (!letras.test(nombre) || !letras.test(apellido)) {
        msg.innerHTML = "El nombre y apellido solo pueden tener letras";
        return;
    }

    const nacimiento = new Date(fecha + "T00:00:00");
    const hoy = new Date();

    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const diferencia = hoy.getMonth() - nacimiento.getMonth();

    if (diferencia < 0 || (diferencia === 0 && hoy.getDate() < nacimiento.getDate())) {
        edad--;
    }

    if (edad < 14 || nacimiento > hoy || isNaN(nacimiento.getTime())) {
        msg.innerHTML = "Debés tener al menos 14 años";
        return;
    }

    const formatoCorreo = /^[^\s@]+@[^\s@]+(?:\.[A-Za-z]{2,})+$/;

    if (!formatoCorreo.test(correo)) {
        msg.innerHTML = "El correo no es válido";
        return;
    }

    let usuarios = obtenerUsuarios();

    if (usuarios.find(u => u.usuario.toLowerCase() === usuario.toLowerCase())) {
        msg.innerHTML = "Ese usuario ya existe";
        return;
    }

    if (usuarios.find(u => u.correo.toLowerCase() === correo.toLowerCase())) {
        msg.innerHTML = "Ese correo ya está registrado";
        return;
    }

    if (!validarRequisitos(password, "req")) {
        msg.innerHTML = "La contraseña no cumple los requisitos";
        return;
    }

    if (password !== repetir) {
        msg.innerHTML = "Las contraseñas no coinciden";
        return;
    }

    usuarios.push({ nombre, apellido, fecha, usuario, correo, password });
    guardarUsuarios(usuarios);

    msg.innerHTML = "Cuenta creada correctamente";
}

// RECUPERACIÓN DE CONTRASEÑA

function mostrarRecuperacion() {
    document.getElementById("acceso").classList.add("hidden");
    document.getElementById("recuperacion").classList.remove("hidden");
    msg.innerHTML = "";
}

function volverLogin() {
    document.getElementById("recuperacion").classList.add("hidden");
    document.getElementById("acceso").classList.remove("hidden");
    msg.innerHTML = "";
}

function recuperarPassword() {
    const correo = document.getElementById("recCorreo").value.trim();
    const password = document.getElementById("recPass").value;
    const repetir = document.getElementById("recRepetirPass").value;

    if (!correo || !password || !repetir) {
        msg.innerHTML = "Completá todos los campos";
        return;
    }

    const formatoCorreo = /^[^\s@]+@[^\s@]+(?:\.[A-Za-z]{2,})+$/;

    if (!formatoCorreo.test(correo)) {
        msg.innerHTML = "El correo no es válido";
        return;
    }

    let usuarios = obtenerUsuarios();

    const indice = usuarios.findIndex(
        u => u.correo.toLowerCase() === correo.toLowerCase()
    );

    if (indice === -1) {
        msg.innerHTML = "No existe una cuenta con ese correo";
        return;
    }

    if (!validarRequisitos(password, "rec")) {
        msg.innerHTML = "La nueva contraseña no cumple los requisitos";
        return;
    }

    if (password === usuarios[indice].password) {
        msg.innerHTML = "La nueva contraseña debe ser diferente a la anterior";
        return;
    }

    if (password !== repetir) {
        msg.innerHTML = "Las contraseñas no coinciden";
        return;
    }

    usuarios[indice].password = password;
    guardarUsuarios(usuarios);

    msg.innerHTML = "Contraseña cambiada correctamente";

    document.getElementById("recCorreo").value = "";
    document.getElementById("recPass").value = "";
    document.getElementById("recRepetirPass").value = "";

    validarRequisitos("", "rec");
}

// BLOQUEO DE INICIO DE SESIÓN

function iniciarBloqueoLogin() {
    const tiempoFinal = Number(localStorage.getItem("bloqueoLoginHasta"));

    if (intervaloBloqueo) clearInterval(intervaloBloqueo);

    botonLogin.disabled = true;
    botonLogin.style.opacity = "0.5";
    botonLogin.style.cursor = "not-allowed";

    function actualizarCuentaRegresiva() {
        const segundosRestantes = Math.ceil((tiempoFinal - Date.now()) / 1000);

        if (segundosRestantes <= 0) {
            clearInterval(intervaloBloqueo);
            intervaloBloqueo = null;

            localStorage.removeItem("bloqueoLoginHasta");
            localStorage.removeItem("intentosLogin");

            botonLogin.disabled = false;
            botonLogin.textContent = textoOriginalLogin;
            botonLogin.style.opacity = "1";
            botonLogin.style.cursor = "pointer";

            msg.innerHTML = "Ya podés volver a iniciar sesión.";
            return;
        }

        botonLogin.textContent = "Bloqueado (" + segundosRestantes + "s)";
        msg.innerHTML = "Demasiados intentos. Esperá " + segundosRestantes + " segundos.";
    }

    actualizarCuentaRegresiva();
    intervaloBloqueo = setInterval(actualizarCuentaRegresiva, 1000);
}

// INICIO DE SESIÓN

function login() {
    const tiempoFinal = Number(localStorage.getItem("bloqueoLoginHasta"));

    if (tiempoFinal && Date.now() < tiempoFinal) {
        iniciarBloqueoLogin();
        return;
    }

    const usuario = document.getElementById("loginUser").value.trim();
    const password = document.getElementById("loginPass").value;

    if (!usuario || !password) {
        msg.innerHTML = "Completá el usuario y la contraseña.";
        return;
    }

    const usuarios = obtenerUsuarios();

    const encontrado = usuarios.find(
        u => u.usuario === usuario && u.password === password
    );

    if (!encontrado) {
        let intentos = Number(localStorage.getItem("intentosLogin")) || 0;
        intentos++;

        if (intentos >= 3) {
            localStorage.setItem("bloqueoLoginHasta", Date.now() + 30000);
            localStorage.removeItem("intentosLogin");
            iniciarBloqueoLogin();
        } else {
            localStorage.setItem("intentosLogin", intentos);
            msg.innerHTML = "Usuario o contraseña incorrectos. Intentos: " + intentos + " de 3.";
        }

        return;
    }

    localStorage.removeItem("intentosLogin");
    localStorage.removeItem("bloqueoLoginHasta");
    localStorage.setItem("usuarioActivo", usuario);

    mostrarPanel();
}

function mostrarPanel() {
    auth.classList.add("hidden");
    panel.classList.remove("hidden");

    const usuario = localStorage.getItem("usuarioActivo");

    saludo.innerHTML = "Bienvenido, " + usuario;
    feliz.style.display = "flex";

    setTimeout(() => {
        feliz.style.display = "none";
    }, 2500);

    cargarGastos();
}

// GASTOS: CREAR, CONSULTAR, MODIFICAR Y ELIMINAR

function obtenerGastos() {
    const usuario = localStorage.getItem("usuarioActivo");

    return JSON.parse(localStorage.getItem("gastos_" + usuario) || "[]");
}

function guardarGastos(gastos) {
    const usuario = localStorage.getItem("usuarioActivo");

    localStorage.setItem("gastos_" + usuario, JSON.stringify(gastos));
}

function agregarGasto() {
    const concepto = document.getElementById("concepto").value.trim();
    const monto = Number(document.getElementById("monto").value);
    const categoria = document.getElementById("categoria").value;

    if (!concepto || !document.getElementById("monto").value.trim()) {
        alert("Completá todos los campos");
        return;
    }

    if (!Number.isFinite(monto) || monto <= 0) {
        alert("Ingresá un monto válido mayor que cero");
        return;
    }

    let gastos = obtenerGastos();

    gastos.push({ concepto, monto, categoria });

    guardarGastos(gastos);

    document.getElementById("concepto").value = "";
    document.getElementById("monto").value = "";

    cargarGastos();
}

// MODIFICAR GASTO

function editarGasto(i) {
    let gastos = obtenerGastos();
    const gasto = gastos[i];

    if (!gasto) return;

    const nuevoConcepto = prompt("Modificar concepto:", gasto.concepto);

    if (nuevoConcepto === null) return;

    if (!nuevoConcepto.trim()) {
        alert("El concepto no puede estar vacío");
        return;
    }

    const nuevoMontoTexto = prompt("Modificar monto:", gasto.monto);

    if (nuevoMontoTexto === null) return;

    const nuevoMonto = Number(nuevoMontoTexto);

    if (!Number.isFinite(nuevoMonto) || nuevoMonto <= 0) {
        alert("Ingresá un monto válido mayor que cero");
        return;
    }

    const categorias = ["Comida", "Transporte", "Hogar", "Educación", "Ocio", "Otros"];

    const nuevaCategoria = prompt(
        "Modificar categoría:\n" + categorias.join(", "),
        gasto.categoria
    );

    if (nuevaCategoria === null) return;

    if (!categorias.includes(nuevaCategoria)) {
        alert("La categoría no es válida");
        return;
    }

    gastos[i] = {
        concepto: nuevoConcepto.trim(),
        monto: nuevoMonto,
        categoria: nuevaCategoria
    };

    guardarGastos(gastos);
    cargarGastos();

    alert("Gasto modificado correctamente");
}

// ELIMINAR GASTO

function eliminarGasto(i) {
    let gastos = obtenerGastos();

    if (!gastos[i]) return;

    if (!confirm("¿Estás seguro de que querés eliminar este gasto?")) {
        return;
    }

    gastos.splice(i, 1);

    guardarGastos(gastos);
    cargarGastos();
}

// EVITAR QUE EL CONCEPTO INGRESE CÓDIGO HTML

function escaparHTML(texto) {
    return String(texto).replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[caracter]);
}

// MOSTRAR GASTOS Y ACTUALIZAR TOTALES

function cargarGastos() {
    const tabla = document.getElementById("tablaGastos");

    tabla.innerHTML = "";

    let gastos = obtenerGastos();
    let total = 0;

    gastos.forEach((gasto, index) => {
        total += Number(gasto.monto);

        tabla.innerHTML += `
            <tr>
                <td>${escaparHTML(gasto.concepto)}</td>
                <td>$${Number(gasto.monto).toFixed(2)}</td>
                <td>${escaparHTML(gasto.categoria)}</td>
                <td>
                    <button onclick="editarGasto(${index})"
                    style="background:#d4af37;color:black;padding:8px;border-radius:8px;">
                        Editar
                    </button>

                    <button onclick="eliminarGasto(${index})"
                    style="background:red;color:white;padding:8px;border-radius:8px;">
                        Eliminar
                    </button>
                </td>
            </tr>
        `;
    });

    document.getElementById("total").innerText = total.toFixed(2);
    document.getElementById("cantidad").innerText = gastos.length;
}

// CERRAR SESIÓN

function cerrarSesion() {
    localStorage.removeItem("usuarioActivo");
    location.reload();
}

// CAMBIO DE TEMA

function aplicarTema() {
    const temaGuardado = localStorage.getItem("tema");
    const botonTema = document.getElementById("themeBtn");

    if (temaGuardado === "oscuro") {
        document.body.classList.add("dark");
    } else {
        document.body.classList.remove("dark");
    }

    botonTema.textContent =
        document.body.classList.contains("dark") ? "☀️" : "🌙";
}

aplicarTema();

document.getElementById("themeBtn").addEventListener("click", () => {
    const oscuro = document.body.classList.toggle("dark");

    localStorage.setItem("tema", oscuro ? "oscuro" : "claro");

    document.getElementById("themeBtn").textContent =
        oscuro ? "☀️" : "🌙";
});

// MANTENER SESIÓN

if (localStorage.getItem("usuarioActivo")) {
    mostrarPanel();
}

// COMPROBAR BLOQUEO ACTIVO

if (localStorage.getItem("bloqueoLoginHasta")) {
    iniciarBloqueoLogin();
}
