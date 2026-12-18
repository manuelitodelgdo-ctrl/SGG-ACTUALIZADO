
import { supabase } from "./supabase.js";

const formulario = document.getElementById("registerForm");
const campoPassword = document.getElementById("regPass");
const botonRegistro = formulario.querySelector('button[type="submit"]');
const mensaje = document.getElementById("msg");

function actualizarRequisitos() {
    const password = campoPassword.value;

    const requisitos = [
        { id: "reqLargo", cumple: password.length >= 8, texto: "Mínimo 8 caracteres" },
        { id: "reqMayus", cumple: /[A-Z]/.test(password), texto: "Una mayúscula" },
        { id: "reqMinus", cumple: /[a-z]/.test(password), texto: "Una minúscula" },
        { id: "reqNumero", cumple: /[0-9]/.test(password), texto: "Un número" },
        { id: "reqSimbolo", cumple: /[^A-Za-z0-9]/.test(password), texto: "Un símbolo" }
    ];

    let todosCumplidos = true;

    requisitos.forEach(requisito => {
        const elemento = document.getElementById(requisito.id);
        if (!elemento) return;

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

formulario.addEventListener("submit", async event => {
    event.preventDefault();

    const nombre = document.getElementById("regNombre").value.trim();
    const apellido = document.getElementById("regApellido").value.trim();
    const fecha = document.getElementById("regFecha").value;
    const usuario = document.getElementById("regUsuario").value.trim();
    const correo = document.getElementById("regCorreo").value.trim().toLowerCase();
    const password = campoPassword.value;
    const repetirPass = document.getElementById("regRepetirPass").value;

    const soloLetras = /^[\p{L}\s'-]+$/u;
    const formatoCorreo = /^[^\s@]+@[^\s@]+(?:\.[A-Za-z]{2,})+$/;

    if (!nombre || !apellido || !fecha || !usuario || !correo || !password || !repetirPass) {
        mensaje.textContent = "Completá todos los campos.";
        return;
    }

    if (!soloLetras.test(nombre) || !soloLetras.test(apellido)) {
        mensaje.textContent = "El nombre y el apellido solo pueden contener letras.";
        return;
    }

    const nacimiento = new Date(fecha + "T00:00:00");
    const hoy = new Date();

    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const diferenciaMes = hoy.getMonth() - nacimiento.getMonth();

    if (diferenciaMes < 0 || (diferenciaMes === 0 && hoy.getDate() < nacimiento.getDate())) {
        edad--;
    }

    if (isNaN(nacimiento.getTime()) || nacimiento > hoy || edad < 14) {
        mensaje.textContent = "Debés tener al menos 14 años para registrarte.";
        return;
    }

    if (!formatoCorreo.test(correo)) {
        mensaje.textContent = "Ingresá un correo electrónico válido.";
        return;
    }

    if (!actualizarRequisitos()) {
        mensaje.textContent = "La contraseña no cumple todos los requisitos.";
        return;
    }

    if (password !== repetirPass) {
        mensaje.textContent = "Las contraseñas no coinciden.";
        return;
    }

    botonRegistro.disabled = true;
    mensaje.textContent = "Verificando nombre de usuario...";

    try {
        const { data: disponible, error: errorConsulta } = await supabase
            .rpc("usuario_sgg_disponible", {
                nombre_usuario: usuario
            });

        if (errorConsulta) {
            throw new Error("No se pudo verificar el nombre de usuario: " + errorConsulta.message);
        }

        if (!disponible) {
            mensaje.textContent = "Ese nombre de usuario ya está ocupado.";
            return;
        }

        mensaje.textContent = "Creando tu cuenta...";

        const { data, error } = await supabase.auth.signUp({
            email: correo,
            password,
            options: {
                emailRedirectTo: new URL("index.html", window.location.href).toString(),
                data: {
                    nombre,
                    apellido,
                    fecha,
                    usuario
                }
            }
        });

        if (error) {
            console.error("Error de registro:", error);

            if (error.message.toLowerCase().includes("already registered")) {
                mensaje.textContent = "Ese correo ya está registrado.";
            } else {
                mensaje.textContent = "No se pudo crear la cuenta: " + error.message;
            }

            return;
        }

        if (!data.user) {
            throw new Error("Supabase no devolvió los datos de la cuenta.");
        }

        if (data.session) {
            mensaje.textContent = "¡Cuenta creada correctamente! Ya podés volver al inicio.";
        } else {
            mensaje.textContent = "¡Cuenta creada! Revisá tu correo y confirmá la dirección para poder iniciar sesión.";
        }

        formulario.reset();
        actualizarRequisitos();

    } catch (error) {
        console.error("Error de registro:", error);
        mensaje.textContent = "Ocurrió un error al registrarte: " + error.message;

    } finally {
        actualizarRequisitos();
    }
});

actualizarRequisitos();
