# ears

What Vybra Stage hears in the mix, besides the drums: which instruments play.

- `yamnet/`: YAMNet, Google's sound-event classifier (AudioSet, 521 classes), as a TensorFlow.js graph model.
  Licensed under the Apache License 2.0. Source: https://www.kaggle.com/models/google/yamnet (tfJs, version 1).
- `tf.min.js`: TensorFlow.js 4.22.0 (`dist/tf.es2017.min.js`), Apache License 2.0, https://github.com/tensorflow/tfjs.
- `worker.js`: runs the model on the last second of sound, once a second, in its own thread.

The Apache License 2.0: http://www.apache.org/licenses/LICENSE-2.0
