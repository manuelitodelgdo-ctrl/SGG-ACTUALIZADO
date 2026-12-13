
// Obtener usuarios y conservar las cuentas anteriores.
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

    // Mantener una copia temporal para compatibilidad con los otros archivos.
    localStorage.setItem("usuarios", JSON.stringify(usuarios));
}

function recuperarPassword() {
    const correo = document.getElementById("recCorreo").value.trim().toLowerCase();
    const nuevaPass = document.getElementById("recPass").value;
    const repetirPass = document.getElementById("recRepetirPass").value;
    const mensaje = document.getElementById("msg");

    if (!correo || !nuevaPass || !repetirPass) {
        mensaje.textContent = "Completá todos los campos.";
        return;
    }

    const usuarios = obtenerUsuarios();

    const indice = usuarios.findIndex(
        usuario => usuario.correo.toLowerCase() === correo
    );

    if (indice === -1) {
        mensaje.textContent = "No existe una cuenta con ese correo.";
        return;
    }

    const segura =
        nuevaPass.length >= 8 &&
        /[A-Z]/.test(nuevaPass) &&
        /[a-z]/.test(nuevaPass) &&
        /[0-9]/.test(nuevaPass) &&
        /[^A-Za-z0-9]/.test(nuevaPass);

    if (!segura) {
        mensaje.textContent = "La contraseña debe tener 8 caracteres, mayúscula, minúscula, número y símbolo.";
        return;
    }

    if (nuevaPass === usuarios[indice].password) {
        mensaje.textContent = "La nueva contraseña debe ser diferente a la anterior.";
        return;
    }

    if (nuevaPass !== repetirPass) {
        mensaje.textContent = "Las contraseñas no coinciden.";
        return;
    }

    usuarios[indice].password = nuevaPass;

    guardarUsuarios(usuarios);

    mensaje.textContent = "¡Contraseña actualizada correctamente!";

    document.getElementById("recCorreo").value = "";
    document.getElementById("recPass").value = "";
    document.getElementById("recRepetirPass").value = "";
}
