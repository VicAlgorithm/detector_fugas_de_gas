# Monitor de gas · Casa inteligente

Página web del detector de fugas de gas (ESP32 + MQ-2) y del actuador que cierra la válvula.
Sistemas Embebidos e IoT · UAEMex.

- Lectura en vivo con la línea del umbral
- Historial por día, semana y mes
- Estado del actuador (con luz / sin señal) y de la válvula (abierta / cerrada)
- Registro de fugas
- Funciona en laptop y celular

## Cómo funciona

El ESP32 detector sube sus lecturas a **Firebase Realtime Database** y esta página las lee.
Si el detector se queda sin internet, guarda un resumen cada 5 minutos y los sube cuando vuelve la conexión.

## Configuración

Edita `js/config.js` y pon la URL de tu base de datos en `firebaseUrl`.
Mientras no la pongas, la página funciona en modo demostración con datos simulados.

## Publicar en Vercel

Es una página estática (HTML, CSS y JS), no necesita compilar nada:
Vercel → Add New → Project → importar este repositorio → Framework Preset: **Other** → Deploy.
