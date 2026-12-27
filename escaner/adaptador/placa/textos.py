"""Lo que se lee al tocar cada pieza, y la lista de compras. Los precios son de diciembre de 2026 y aproximados."""
MOD = 'Va en una tira hembra: se enchufa y se puede cambiar.'
QUE = {
  'U1': ('El cerebro. Le pregunta al carro, junta los sensores y le manda todo a la tableta por Bluetooth.', 'Va en dos tiras hembra de 15. El USB apunta al lado de los focos. Compara los letreros antes de enchufarlo.'),
  'U2': ('Traduce entre los 3.3 V del ESP32 y las señales de la red del carro.', MOD + ' Antes hay que quitarle su resistencia de 120 ohms: el carro ya trae las suyas. Fíjate en los letreros: hay módulos con las patas al revés.'),
  'U3': ('Mide las 4 entradas de sensores con mucha precisión: distingue cambios de una décima de milivolt.', MOD + ' Fíjate en los letreros.'),
  'U4': ('Baja los 12 V del carro a 5 V.', 'Ajústalo a 5.0 V con el multímetro ANTES de soldar sus cables. Va pegado con cinta doble cara.'),
  'J1': ('Aquí llega el cable del enchufe OBD.', 'Los números son los del enchufe del carro. Los pines 4 y 5 van juntos.'),
  'J2': ('Aquí llegan los 8 cables del conector de sensores.', 'Se sueldan en el mismo orden que los pines del conector: 5V es el 1 y N- es el 8.'),
  'J3': ('Pines libres del ESP32, para agregar después otra red: la segunda de Ford o la de los GM de antes de 2008.', 'No lleva nada por ahora.'),
  'F1': ('Si hay un corto, corta la corriente. Cuando se enfría se repone solo.', 'No tiene lado.'),
  'D1': ('Se come los picos de voltaje del alternador antes de que lleguen al resto.', 'La raya va del lado marcado con K.'),
  'D2': ('Si los cables se conectan al revés, no deja pasar la corriente.', 'La raya va del lado marcado con K.'),
  'D3': ('Protege al aislador del golpe de corriente que da la válvula al soltarse.', 'La raya va del lado marcado con K.'),
  'C1': ('Guarda corriente para los bajones, por ejemplo al dar marcha.', 'Tiene lado: la pata larga va en el +.'),
  'C2': ('Quita el ruido de la medición de batería.', 'No tiene lado.'),
  'Q1': ('Pasa el aviso del nitro con luz: el cable del nitro nunca toca al ESP32.', 'El punto del chip va en la pata cuadrada.'),
  'R9': ('Junto con la de 10 k baja la batería 7.8 veces para poder medirla.', 'No tiene lado.'), 'R10': ('Junto con la de 68 k baja la batería 7.8 veces para poder medirla.', 'No tiene lado.'),
  'R11': ('Limita la corriente que prende la luz del aislador.', 'No tiene lado.'),
}
for i in range(1, 5):
  QUE[f'R{i}'] = (f'Con la de 15 k baja el sensor {i} de 5 V a 3 V. También lo protege si por error le llegan 12 V.', 'No tiene lado.')
  QUE[f'R{i + 4}'] = (f'Con la de 10 k baja el sensor {i} de 5 V a 3 V.', 'No tiene lado.')
  QUE[f'C{i + 2}'] = (f'Quita el ruido de las bujías en el sensor {i}.', 'No tiene lado.')
for d, r, t in (('D4', 'R12', 'Prendido: el adaptador tiene corriente.'), ('D5', 'R13', 'Parpadea: espera a la tableta. Fijo: ya está conectada.'), ('D6', 'R14', 'Parpadea cuando pasan datos del carro.'), ('D7', 'R15', 'Prendido: el nitro está abierto.')):
  QUE[d] = (t, 'Tiene lado: la pata corta va en la pata cuadrada.'); QUE[r] = ('Limita la corriente del foco.', 'No tiene lado.')

# (cantidad, qué es, cómo pedirlo, pesos o None, de dónde sale el precio, para qué parte)
COMPRAS = [
  (1, 'ESP32', 'ESP32 DevKit V1 de 30 pines, con módulo WROOM-32 (no S3 ni C3)', 146, 'visto', 'base'),
  (1, 'Módulo CAN', 'SN65HVD230, de 3.3 V', 30, 'visto', 'base'),
  (1, 'Convertidor a 5 V', 'Módulo MP1584 ajustable, que aguante 28 V', 51, 'visto', 'base'),
  (1, 'Cable OBD2', 'Enchufe macho de 16 pines con cable de 30 cm y puntas abiertas', 253, 'visto', 'base'),
  (1, 'Bornera', '4 tornillos, paso 5.08 mm (o dos de 2 que se enganchan)', 15, 'estimado', 'base'),
  (4, 'Tira hembra', 'Header hembra 2.54 mm: dos de 15, una de 10 y una de 6 (se cortan de tiras de 40)', 30, 'estimado', 'base'),
  (1, 'Fusible que se repone', 'PTC de 500 mA y 60 V: MF-R050 o RXEF050', 10, 'estimado', 'base'),
  (1, 'Supresor de picos', 'P6KE24A (el que termina en A, no en CA)', 10, 'estimado', 'base'),
  (1, 'Diodo de entrada', '1N5819', 4, 'estimado', 'base'),
  (1, 'Capacitor', 'Electrolítico de 100 µF y 35 V, 8 mm', 4, 'estimado', 'base'),
  (5, 'Capacitor chico', 'Cerámico de 100 nF (dice 104)', 10, 'estimado', 'base'),
  (4, 'Focos LED', '3 mm: rojo, azul, verde y naranja', 8, 'estimado', 'base'),
  (4, 'Resistencia 220', '1/4 W: rojo, rojo, negro, negro, café', 4, 'estimado', 'base'),
  (1, 'Resistencia 68 k', '1/4 W al 1 %: azul, gris, negro, rojo, café', 1, 'estimado', 'base'),
  (5, 'Resistencia 10 k', '1/4 W al 1 %: café, negro, negro, rojo, café', 5, 'estimado', 'base'),
  (1, 'Prensacable', 'PG9', 10, 'estimado', 'base'),
  (1, 'Lector de sensores', 'Módulo ADS1115 de 16 bits', 51, 'visto', 'sensores'),
  (4, 'Resistencia 15 k', '1/4 W al 1 %: café, verde, negro, rojo, café', 4, 'estimado', 'sensores'),
  (1, 'Conector', 'GX16 de 8 pines, par macho y hembra', 60, 'estimado', 'sensores'),
  (1, 'Aislador', 'PC817', 3, 'visto', 'nitro'),
  (1, 'Diodo del nitro', '1N4148', 1, 'estimado', 'nitro'),
  (1, 'Resistencia 2.2 k', '1/4 W: rojo, rojo, negro, café, café', 1, 'estimado', 'nitro'),
]
