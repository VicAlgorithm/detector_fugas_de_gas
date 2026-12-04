// ================================================================
//  CONFIGURACIÓN DE LA PÁGINA — solo edita este archivo
// ================================================================
window.CONFIG = {
  // "nube" → lee las lecturas reales que el ESP32 sube a Firebase
  // "demo" → datos simulados (también se usa si no pusiste firebaseUrl)
  modo: "nube",

  // URL de tu Realtime Database de Firebase (sin / al final)
  // Ejemplo: "https://monitor-gas-1234-default-rtdb.firebaseio.com"
  firebaseUrl: "https://monitor-gas-24410-default-rtdb.firebaseio.com",

  // Umbral por defecto (el real lo manda el ESP32)
  umbral: 1800,

  // Cada cuánto se pide una lectura nueva (milisegundos)
  intervaloMs: 2500,

  // Si el detector no manda nada en este tiempo, se marca "sin señal"
  tiempoSinSenalMs: 20000,

  // Minutos que se ven en la gráfica en vivo
  minutosEnVivo: 5
};
