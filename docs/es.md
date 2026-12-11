# Phyn

Controle su **corte de agua inteligente Phyn** desde Gladys: corte el agua de la casa, siga el caudal, la presión y el consumo del día, y reaccione a las alertas de fuga de Phyn en sus escenas.

## Dispositivos compatibles

| Producto                          | En Gladys                                                                                                                                            |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Válvula **Phyn Plus** (PP1, PP2)  | Válvula de agua (abierta/cerrada), modo ausencia, corte automático, alerta de fuga, caudal, presión, temperatura del agua, consumo del día, contador |
| **Phyn Smart Water Sensor** (PW1) | Agua detectada, temperatura, humedad, batería                                                                                                        |

El Phyn Smart Water Assistant (PC1, solo supervisión) aún no es compatible.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Phyn** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Los dispositivos Phyn solo son accesibles a través de la **nube Phyn** (no hay API local): se necesita conexión a internet.

1. Abra la pestaña **Configuración** de la integración.
2. Introduzca el **correo electrónico** y la **contraseña** de la cuenta que usa en la aplicación Phyn. Las cuentas con verificación en dos pasos no son compatibles.
3. Elija las **unidades**: °C y bar, o °F y psi. Los volúmenes siempre se indican en litros (consumo del día) y metros cúbicos (contador), ya que Gladys no tiene unidad de galón. Las unidades se aplican a los dispositivos añadidos después.
4. Si lo desea, cambie el **intervalo de actualización** (un minuto por defecto, como la aplicación Phyn).
5. Guarde y haga clic en **Probar la conexión Phyn**: el mensaje indica cuántos dispositivos se encontraron.
6. Abra la pestaña **Descubrimiento** y añada sus dispositivos Phyn.

El estado de conexión de la pantalla Configuración se pone en rojo cuando Phyn rechaza el inicio de sesión (correo o contraseña cambiados en la aplicación) o no está disponible. Cada dispositivo muestra también una insignia **nube**, o **inaccesible** cuando Phyn lo indica sin conexión.

## Uso

- **Válvula de agua**: `1` = abierta (el agua pasa), `0` = cerrada. Cerrarla corta el agua de toda la casa.
- **Modo ausencia**: Phyn se vuelve mucho más sensible a cualquier uso de agua cuando no hay nadie en casa.
- **Corte automático**: Phyn cierra la válvula por sí mismo si detecta una fuga importante.
- **Alerta de fuga**: `1` mientras haya una alerta de fuga (fuga, microfuga, flujo recurrente, corte sin conexión) abierta en la aplicación Phyn.

## Escenas y paneles

**Disparadores de escena**

- **Alerta Phyn recibida**: una nueva alerta Phyn (fuga, riesgo de helada, presión alta, agua detectada, batería baja…). Filtre por dispositivo y tipo de alerta; la escena recibe `alert_type`, `message` y `device_name`.
- **Dispositivo Phyn en línea/sin conexión**: un dispositivo perdió su conexión con la nube Phyn, o la recuperó (`status`: `offline` u `online`).
- **Prueba de fugas Phyn terminada**: terminó una prueba de fugas; filtre por el resultado (`ok`, `warning`, `leak`).

**Acciones de escena**

- **Abrir o cerrar la válvula Phyn**: por ejemplo, cortar el agua cuando un detector de fugas de otra marca detecta agua. Salida: `valve_open`.
- **Ajustar el modo ausencia Phyn**: activarlo cuando se arma la alarma de la casa. Salida: `away_mode`.
- **Iniciar una prueba de fugas Phyn**: cierra la válvula unos minutos para buscar una fuga oculta, mejor de noche. Salida: `started`.
- **Actualizar Phyn ahora**: lee todos los dispositivos de inmediato. Salidas: `devices`, `active_alerts`, `leaks`.

**Widget del panel**

El widget **Resumen del agua Phyn** muestra en directo el caudal, la presión, la temperatura y el consumo del día, el estado de la válvula, las alertas abiertas, el modo ausencia, el corte automático, la última prueba de fugas y la conexión, con un botón **Cerrar válvula** (o **Abrir válvula**) y un botón **Prueba de fugas**. Ambos piden confirmación. Elija el dispositivo en los ajustes del widget, o déjelo vacío para mostrar la primera válvula.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-phyn/issues).

Esta integración no está afiliada a Phyn LLC. Usa la misma API en la nube que la aplicación móvil Phyn, que Phyn puede cambiar sin previo aviso.
