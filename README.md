# Kuntur Neural

Laboratorio interactivo de la Semana 11 de Machine Learning y Deep Learning. Permite seguir una transferencia sintética desde sus cinco variables hasta la decisión de aprobarla, revisarla o bloquearla. Kuntur Bank es ficticio; los pesos, activaciones, predicciones y métricas sí se calculan con TensorFlow.js.

## Ejecutar localmente

Con Node.js 22 y npm, desde la raíz del proyecto:

```sh
npm ci
npm run dev
```

Abre la dirección local que muestre Vite y pulsa **Explorar la demo**. También puedes registrar un perfil simulado. Las credenciales locales se derivan con PBKDF2 y una sal individual; esta sesión no proporciona seguridad bancaria ni aísla datos entre analistas del mismo navegador. No uses información personal real.

```sh
npm test          # Pruebas del motor y del intercambio CSV
npm run build     # Genera dist/
npm run preview   # Sirve localmente el build generado
```

Para alojar el frontend como sitio estático, sirve el contenido completo de `dist/`, incluido `demo.json`, bajo un mismo origen HTTPS. Usa HTTP en localhost o HTTPS para Web Crypto. No abras el HTML directamente con `file://`. La aplicación no necesita backend, CDN, claves ni llamadas a servicios externos.

## Datos y modelo

- 2 000 operaciones sintéticas reproducibles (semilla 1107). Las etiquetas surgen de un puntaje latente con interacciones entre monto, distancia, frecuencia, horario y antigüedad, más ruido. El decil superior se etiqueta como fraude. Ningún ID es una señal del modelo.
- División estratificada: 1 400 ejemplos para ajustar pesos, 300 para validación y 300 reservados para prueba. Cada variable se normaliza con límites conocidos, sin extraer estadísticas del conjunto de prueba.
- Arquitectura inicial `5 → 12 → 6 → 1`, **157 parámetros**, ReLU en las ocultas y sigmoide en la salida. Adam, entropía cruzada binaria, 30 épocas, lotes de 32 y tasa 0,001. La demo pondera 9:1 los ejemplos fraudulentos. La ponderación es opcional para nuevos entrenamientos.
- `public/demo.json` incluye pesos y sesgos realmente entrenados. Para reproducir su preparación con la misma biblioteca JavaScript: `node scripts/demo.js`. El entrenamiento interactivo y las inferencias se ejecutan en el navegador con el backend CPU; la visualización usa la GPU cuando hay WebGL.
- Los pulsos ilustran el orden de cálculo, no su latencia ni la magnitud de gradientes individuales. Las fibras de un haz representan **un único peso**. Arrastra para rotar, usa la rueda para acercar y pulsa una neurona para inspeccionarla. Con WebGL no disponible se utiliza un esquema SVG.
- La explicación sustituye una variable por la mediana de entrenamiento y mide el cambio en puntos porcentuales del riesgo. No demuestra causalidad. Los umbrales operativos (30 y 70 %) son independientes del umbral binario de evaluación (50 %).

## Recorrido para exponer

1. **Historial de datos:** inspecciona una operación y compara sus valores originales y normalizados. Descarga el CSV para ver el formato que admite la importación.
2. **Arquitectura:** modifica una capa y observa cómo cambia el número de parámetros.
3. **Entrenamiento:** inicia el ajuste, pausa y continúa. Contrasta pérdida de entrenamiento y validación. Cancelar conserva los pesos en memoria; comenzar un nuevo entrenamiento inicializa otro modelo.
4. **Evaluación:** selecciona el último entrenamiento o el modelo activo. Explora la matriz, la curva precisión–sensibilidad y las consecuencias de cambiar el umbral.
5. **Registro de modelos:** registra, revisa, aprueba y activa la versión. El guardado comprueba una predicción antes y después de cargar desde IndexedDB.
6. **Simulador:** compara un escenario habitual con uno sospechoso. Fija un análisis antes del segundo para comparar el riesgo y las activaciones.
7. **Cola de verificación y guía:** revisa una alerta y explica la diferencia entre la decisión humana y la etiqueta. La neurona de prueba permite experimentar con peso, sesgo y función de activación.

## Organización y tecnologías

| Ruta | Responsabilidad |
|---|---|
| `src/engine.js` | Dataset, particiones, TensorFlow.js Layers, entrenamiento, inferencia y métricas |
| `src/Network.jsx` | Escena Three.js con React Three Fiber, controles orbitales, fibras Bézier, partículas, bloom y alternativa SVG |
| `src/Login.jsx` | Acceso, constelaciones Canvas 2D y perfil simulado |
| `src/main.jsx` | React, navegación, simulador, arquitectura y entrenamiento |
| `src/Data.jsx`, `src/csv.js` | Exploración, exportación y validación CSV con Papa Parse |
| `src/Models.jsx` | Evaluación, registro, comprobación de persistencia y activación |
| `src/Extra.jsx` | Cola de verificación y guía didáctica |
| `src/store.js` | Almacenamiento local versionado |
| `tests/core.test.js` | Pruebas de funciones críticas y de conservación de predicciones |

La iconografía se incluye con Lucide React. Los gráficos métricos se generan en SVG a partir de los registros reales de cada época y de predicciones sobre las muestras de prueba.

## Resultados y límites

La demo incluida, evaluada al 50 % sobre su prueba reservada, detecta **28 de 30 fraudes**, con 33 falsas alarmas: sensibilidad 93,3 %, precisión 45,9 %, F1 61,5 % y exactitud 88,3 %. La línea base «todo legítimo» alcanza 90 % de exactitud pero no detecta ningún fraude. El intercambio entre cobertura y falsas alarmas es parte del ejercicio.

Los resultados describen este dataset sintético y no validan una aplicación financiera real. Cambiar el umbral mirando la prueba es exploratorio. La salida no está calibrada. No importes CSV reales: las operaciones y decisiones permanecen en el almacenamiento del navegador, cuyo espacio es limitado. La importación admite hasta 10 000 filas y requiere las dos clases. Las versiones registradas sobreviven a recargas; un entrenamiento en curso o todavía no registrado permanece en memoria. El rendimiento del visor depende del dispositivo; se reduce la resolución y se desactiva el bloom si faltan recursos. El restablecimiento se encuentra en **Registro de modelos**.
