
const formulario = document.getElementById("registerForm");

const campoPassword = document.getElementById("regPass");
const botonRegistro = formulario.querySelector('button[type="submit"]');

// Obtener usuarios guardados, conservando las cuentas anteriores.
function obtenerUsuarios() {
    let usuarios = JSON.parse(localStorage.getItem("usuarios_sgg") || "null");

    if (!Array.isArray(usuarios)) {
        usuarios = JSON.parse(localStorage.getItem("usuarios") || "[]");
    }

    if (!Array.isArray(usuarios)) {
        usuarios = [];
    }

    localStorage.setItem("usuarios_sgg", JSON.stringify(usuarios));

    return usuarios;
}

// Guardar usuarios.
function guardarUsuarios(usuarios) {
    localStorage.setItem("usuarios_sgg", JSON.stringify(usuarios));
    localStorage.setItem("usuarios", JSON.stringify(usuarios));
}

// Comprobar los requisitos de la contraseña mientras se escribe.
function actualizarRequisitos() {
    const password = campoPassword.value;

    const requisitos = [
        {
            id: "reqLargo",
            cumple: password.length >= 8,
            texto: "Mínimo 8 caracteres"
        },
        {
            id: "reqMayus",
            cumple: /[A-Z]/.test(password),
            texto: "Una mayúscula"
        },
        {
            id: "reqMinus",
            cumple: /[a-z]/.test(password),
            texto: "Una minúscula"
        },
        {
            id: "reqNumero",
            cumple: /[0-9]/.test(password),
            texto: "Un número"
        },
        {
            id: "reqSimbolo",
            cumple: /[^A-Za-z0-9]/.test(password),
            texto: "Un símbolo"
        }
    ];

    let todosCumplidos = true;

    requisitos.forEach(function(requisito) {
        const elemento = document.getElementById(requisito.id);

        if (requisito.cumple) {
            elemento.textContent = "✔ " + requisito.texto;
            elemento.style.color = "green";
        } else {
            elemento.textContent = "✖ " + requisito.texto;
            elemento.style.color = "red";
            todosCumplidos = false;
        }
    });

    botonRegistro.disabled = !todosCumplidos;
    botonRegistro.style.opacity = todosCumplidos ? "1" : "0.5";
    botonRegistro.style.cursor = todosCumplidos ? "pointer" : "not-allowed";

    return todosCumplidos;
}

campoPassword.addEventListener("input", actualizarRequisitos);

// Validación del formulario de registro.
formulario.addEventListener("submit", function(event) {
    event.preventDefault();

    const nombre = document.getElementById("regNombre").value.trim();
    const apellido = document.getElementById("regApellido").value.trim();
    const fecha = document.getElementById("regFecha").value;
    const usuario = document.getElementById("regUsuario").value.trim();
    const correo = document.getElementById("regCorreo").value.trim().toLowerCase();
    const password = campoPassword.value;
    const repetirPass = document.getElementById("regRepetirPass").value;

    if (!nombre || !apellido || !fecha || !usuario || !correo || !password || !repetirPass) {
        alert("Completá todos los campos.");
        return;
    }

    // Validar nombre y apellido.
    const soloLetras = /^[\p{L}\s'-]+$/u;

    if (!soloLetras.test(nombre) || !soloLetras.test(apellido)) {
        alert("El nombre y el apellido solo pueden contener letras.");
        return;
    }

    // Validar fecha y edad.
    const nacimiento = new Date(fecha + "T00:00:00");
    const hoy = new Date();

    let edad = hoy.getFullYear() - nacimiento.getFullYear();

    const diferenciaMes = hoy.getMonth() - nacimiento.getMonth();

    if (
        diferenciaMes < 0 ||
        (diferenciaMes === 0 && hoy.getDate() < nacimiento.getDate())
    ) {
        edad--;
    }

    if (isNaN(nacimiento.getTime()) || nacimiento > hoy || edad < 14) {
        alert("Debés tener al menos 14 años para registrarte.");
        return;
    }

    // Validar formato del correo.
    const formatoCorreo = /^[^\s@]+@[^\s@]+(?:\.[A-Za-z]{2,})+$/;

    if (!formatoCorreo.test(correo)) {
        alert("Ingresá un correo electrónico válido.");
        return;
    }

    // Comprobar los cinco requisitos.
    if (!actualizarRequisitos()) {
        alert("La contraseña no cumple todos los requisitos.");
        return;
    }

    // Comprobar que las contraseñas coincidan.
    if (password !== repetirPass) {
        alert("Las contraseñas no coinciden.");
        return;
    }

    // Recuperar usuarios guardados.
    let usuarios = obtenerUsuarios();

    const existeCorreo = usuarios.some(
        u => u.correo.toLowerCase() === correo
    );

    const existeUsuario = usuarios.some(
        u => u.usuario.toLowerCase() === usuario.toLowerCase()
    );

    if (existeCorreo) {
        alert("Ese correo ya está registrado.");
        return;
    }

    if (existeUsuario) {
        alert("Ese nombre de usuario ya está ocupado.");
        return;
    }

    // Crear nuevo usuario.
    const nuevoUsuario = {
        nombre: nombre,
        apellido: apellido,
        fecha: fecha,
        usuario: usuario,
        correo: correo,
        password: password
    };

    usuarios.push(nuevoUsuario);

    guardarUsuarios(usuarios);

    alert("¡Cuenta creada correctamente!");

    window.location.href = "index.html";
});

// Estado inicial de los requisitos.
actualizarRequisitos();
