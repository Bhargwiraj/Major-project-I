"""Safe MediaPipe bootstrap utility.

MediaPipe Tasks' `optional_dependencies.py` imports `tensorflow.tools.docs.doc_controls`
solely for API doc generation (`@doc_controls.do_not_generate_docs`), catching only
`ModuleNotFoundError`. On Windows systems where TensorFlow is installed but blocked by
Application Control or slow to initialize, importing MediaPipe directly can raise
ImportError/PermissionError. Providing the lightweight no-op decorator stub when
`SIGNBRIDGE_LOAD_TF_DOCS` is not enabled allows MediaPipe's native C++/TFLite
HandLandmarker runtime to load cleanly and deterministically.
"""

import os
import sys
import types


def import_mediapipe():
    """Import and return the mediapipe module safely."""
    if os.getenv("SIGNBRIDGE_LOAD_TF_DOCS", "0") != "1":
        if "tensorflow" not in sys.modules:
            tf_stub = types.ModuleType("tensorflow")
            tf_tools = types.ModuleType("tensorflow.tools")
            tf_docs = types.ModuleType("tensorflow.tools.docs")
            doc_controls = types.SimpleNamespace(do_not_generate_docs=lambda fn: fn)
            tf_docs.doc_controls = doc_controls
            tf_tools.docs = tf_docs
            tf_stub.tools = tf_tools
            sys.modules["tensorflow"] = tf_stub
            sys.modules["tensorflow.tools"] = tf_tools
            sys.modules["tensorflow.tools.docs"] = tf_docs

    import mediapipe as mp  # noqa: WPS433

    return mp
