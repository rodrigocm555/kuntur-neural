# Kuntur Neural

Laboratorio interactivo de la Semana 11 de Machine Learning y Deep Learning. Permite seguir una transferencia sintética desde sus cinco variables hasta la decisión de aprobarla, revisarla o bloquearla. Kuntur Bank es ficticio; los pesos, activaciones, predicciones y métricas sí se calculan con TensorFlow.js.

## Ejecutar localmente

Con Node.js 22 y npm, desde la raíz del proyecto:

```sh
npm ci
npm run dev
```

Abre la dirección local que muestre Vite y pulsa **Explorar la demo**. También puedes registrar un perfil simulado. Las credenciales locales se derivan con PBKDF2 y una sal individual; cada perfil tiene su propio espacio de trabajo, pero no es una barrera de seguridad para quien controla el navegador. No uses información personal real.

```sh
npm test          # Pruebas del motor y del intercambio CSV
npm run build     # Genera dist/
npm run preview   # Sirve localmente el build generado
```

Para alojar el frontend como sitio estático, sirve el contenido completo de `dist/`, incluido `demo.json`, bajo un mismo origen HTTPS. Usa HTTP en localhost o HTTPS para Web Crypto. No abras el HTML directamente con `file://`. La aplicación no necesita backend, CDN, claves ni llamadas a servicios externos.

## Datos y modelo

TensorFlow.js ejecuta el entrenamiento y la inferencia en el mismo navegador que la interfaz. Keras con Python requeriría otro runtime o un servicio para exponer el modelo; el laboratorio puede operarse como sitio estático y los datos permanecen locales.

- 2 000 operaciones sintéticas reproducibles (semilla 1107). Las etiquetas surgen de un puntaje latente con interacciones entre monto, distancia, frecuencia, horario y antigüedad, más ruido. El decil superior se etiqueta como fraude. Ningún ID es una señal del modelo.
- División estratificada: 1 400 ejemplos para ajustar pesos, 300 para validación y 300 reservados para prueba. Cada variable se normaliza con límites conocidos, sin extraer estadísticas del conjunto de prueba.
- Perceptrón multicapa denso para clasificación binaria. Arquitectura inicial `5 → 12 → 6 → 1`, **157 parámetros**, ReLU en las ocultas y sigmoide en la salida. Cada peso multiplica la activación de una neurona anterior; el sesgo desplaza la suma antes de aplicar la función de activación. Los pesos nuevos se inicializan con Glorot y los sesgos con cero. `model.fit()` hace retropropagación y Adam minimiza la entropía cruzada binaria; por defecto, 30 épocas, lotes de 32 y tasa 0,001. La ponderación opcional multiplica la pérdida de la clase minoritaria por el cociente entre los dos tamaños de clase (9:1 para la demo). La validación no actualiza pesos.
- `public/demo.json` incluye pesos y sesgos realmente entrenados. Para reproducir su preparación con la misma biblioteca JavaScript: `node scripts/demo.js`. El entrenamiento interactivo y las inferencias se ejecutan en el navegador con el backend CPU; la visualización usa la GPU cuando hay WebGL.
- Los pulsos ilustran el orden de cálculo, no su latencia ni la magnitud de gradientes individuales. Las fibras de un haz representan **un único peso**. Arrastra para rotar, usa la rueda para acercar y pulsa una neurona para inspeccionarla. Con WebGL no disponible se utiliza un esquema SVG.
- La explicación sustituye una variable por la mediana de entrenamiento y mide el cambio en puntos porcentuales del riesgo. No demuestra causalidad. Los umbrales operativos (30 y 70 %) son independientes del umbral binario de evaluación (50 %).
- Las etiquetas de la demo, la entidad bancaria y la política operativa son simuladas; los pesos, las activaciones y las puntuaciones se calculan realmente. La matriz cruza etiquetas y predicciones: exactitud = aciertos/total, precisión = VP/(VP+FP), sensibilidad = VP/(VP+FN), especificidad = VN/(VN+FP) y F1 resume precisión y sensibilidad. La curva recorre los cortes de las puntuaciones de prueba, agrupando empates.
- Cada modelo usa sus propios límites, medianas de entrenamiento y muestras de prueba. Cambiar la versión de datos no cambia el borrador ya entrenado, el modelo activo ni su evaluación. Los CSV deben tener al menos siete ejemplos por clase y no repetir el mismo vector de entrada bajo IDs diferentes.

## Recorrido para exponer

1. **Datasets:** inspecciona una operación y compara sus valores originales y normalizados. Descarga una versión en CSV para ver el formato que admite la importación.
2. **Arquitectura:** modifica una capa y observa cómo cambia el número de parámetros.
3. **Entrenamiento:** inicia el ajuste, pausa y continúa. Contrasta pérdida de entrenamiento y validación. Cancelar conserva los pesos en memoria; comenzar un nuevo entrenamiento inicializa otro modelo.
4. **Evaluación:** selecciona el último entrenamiento o el modelo activo. Explora la matriz, la curva precisión–sensibilidad y las consecuencias de cambiar el umbral.
5. **Registro de modelos:** registra, revisa, aprueba y activa la versión. El guardado comprueba una predicción antes y después de cargar desde IndexedDB.
6. **Simulador:** con la demo activa y umbrales 30/70, prueba «Transferencia habitual», «Actividad moderada de madrugada» y «Operación altamente sospechosa». Fija un análisis para comparar el riesgo y las activaciones. Los estados pueden cambiar con otra versión del modelo.
7. **Cola de verificación y guía:** revisa una alerta y explica la diferencia entre la decisión humana y la etiqueta. La neurona de prueba permite experimentar con peso, sesgo y función de activación.

## Espacio de trabajo y datasets

En **Espacio de trabajo → Proyectos** puedes crear, editar, buscar y abrir investigaciones antifraude. El selector de la barra superior cambia todos los módulos a ese proyecto. Los proyectos nuevos comienzan vacíos. En **Datasets**, elige un ejemplo, genera operaciones o importa un CSV. «Destino» permite crear un dataset independiente o añadir una versión; selecciona cualquier versión completa para inspeccionarla o entrenar con ella. El gráfico de distribución muestra las particiones efectivas después del redondeo por clase.

Los proyectos y sus versiones se guardan localmente en IndexedDB, con un espacio por perfil. La sesión y las preferencias visuales usan localStorage. Los pesos se guardan con el adaptador IndexedDB de TensorFlow.js. Cada entrenamiento terminado o cancelado conserva su configuración, su versión de datos y el resultado de prueba al 50 %. Registrar el modelo conserva también sus pesos, normalización y prueba. Cambiar de proyecto descarta los pesos de un borrador no registrado; registra la versión si necesitas volver a usar esos pesos. Los datasets usados por un entrenamiento o modelo no se pueden eliminar por separado.

El historial anterior se incorpora **una sola vez**, sin borrar los originales. Si no se puede identificar al propietario de la antigua sesión por su nombre, la aplicación solicita confirmación antes de importar. Las versiones antiguas sin datos completos verificables conservan su prueba como histórico de solo evaluación. Los registros antiguos permiten reconstruir los entrenamientos registrados, no los borradores que nunca se guardaron. Los perfiles locales separan los datos en la interfaz; no constituyen autenticación bancaria.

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

Los resultados describen este dataset sintético y no validan una aplicación financiera real. Cambiar el umbral mirando la prueba es exploratorio. La salida no está calibrada. No importes CSV reales: las operaciones y decisiones permanecen en el almacenamiento del navegador, cuyo espacio es limitado. La importación admite hasta 10 000 filas y requiere las dos clases. Los pesos de versiones registradas sobreviven a recargas; los de un borrador permanecen en memoria. El rendimiento del visor depende del dispositivo. Para eliminar todos los datos de un proyecto, utiliza **Proyectos → Eliminar proyecto**.
