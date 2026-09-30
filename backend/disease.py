import json
import os
import io

import numpy as np
import tensorflow as tf
from keras.saving import deserialize_keras_object
from PIL import Image
from fastapi import APIRouter, File, HTTPException, UploadFile


router = APIRouter(
    prefix="/api/disease",
    tags=["Disease Prediction"]
)


# ============================================================
# MODEL PATHS
# ============================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(BASE_DIR, "models")

CONFIG_PATH = os.path.join(MODEL_DIR, "config.json")
WEIGHTS_PATH = os.path.join(MODEL_DIR, "model.weights.h5")


# ============================================================
# DISEASE CLASS NAMES
# ============================================================
#
# IMPORTANT:
# Replace these with the EXACT 10 class names and order
# used during model training.
#
# These are currently placeholders.
#

CLASS_NAMES = [
    "Class 1",
    "Class 2",
    "Class 3",
    "Class 4",
    "Class 5",
    "Class 6",
    "Class 7",
    "Class 8",
    "Class 9",
    "Class 10",
]


# ============================================================
# LOAD MODEL
# ============================================================

def load_model():
    print("Loading disease prediction model...")

    if not os.path.exists(CONFIG_PATH):
        raise FileNotFoundError(
            f"Model config not found: {CONFIG_PATH}"
        )

    if not os.path.exists(WEIGHTS_PATH):
        raise FileNotFoundError(
            f"Model weights not found: {WEIGHTS_PATH}"
        )

    # Load model configuration
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        model_config = json.load(f)

    # Deserialize Keras model architecture
    model = deserialize_keras_object(model_config)

    # Load trained weights
    model.load_weights(WEIGHTS_PATH)

    print("Disease prediction model loaded successfully.")

    return model


# Load model when backend starts
model = load_model()


# ============================================================
# IMAGE PREPROCESSING
# ============================================================

def preprocess_image(image: Image.Image):

    # Convert image to RGB
    image = image.convert("RGB")

    # Model expects 224 x 224
    image = image.resize((224, 224))

    # Convert to numpy array
    image_array = np.array(image).astype(np.float32)

    # IMPORTANT:
    #
    # The saved model already contains:
    #
    #     x / 127.5
    #     x - 1
    #
    # Therefore we do NOT normalize the image here.

    # Add batch dimension
    image_array = np.expand_dims(image_array, axis=0)

    return image_array


# ============================================================
# PREDICTION ENDPOINT
# ============================================================

@router.post("/predict")
async def predict_disease(
    file: UploadFile = File(...)
):

    try:

        # ----------------------------------------------------
        # Validate file type
        # ----------------------------------------------------

        allowed_types = {
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp",
        }

        if file.content_type not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail="Please upload a JPG, JPEG, PNG or WEBP image."
            )


        # ----------------------------------------------------
        # Read uploaded file
        # ----------------------------------------------------

        contents = await file.read()

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )


        # ----------------------------------------------------
        # Open image
        # ----------------------------------------------------

        try:

            image = Image.open(
                io.BytesIO(contents)
            )

        except Exception:

            raise HTTPException(
                status_code=400,
                detail="Unable to read the uploaded image."
            )


        # ----------------------------------------------------
        # Preprocess image
        # ----------------------------------------------------

        input_image = preprocess_image(image)


        # ----------------------------------------------------
        # Run model prediction
        # ----------------------------------------------------

        predictions = model.predict(
            input_image,
            verbose=0
        )


        # ----------------------------------------------------
        # Extract probabilities
        # ----------------------------------------------------

        probabilities = predictions[0]

        predicted_index = int(
            np.argmax(probabilities)
        )

        confidence = float(
            probabilities[predicted_index]
        )


        # ----------------------------------------------------
        # Get predicted class name
        # ----------------------------------------------------

        if predicted_index < len(CLASS_NAMES):

            predicted_class = CLASS_NAMES[
                predicted_index
            ]

        else:

            predicted_class = (
                f"Class {predicted_index + 1}"
            )


        # ----------------------------------------------------
        # Get top 3 predictions
        # ----------------------------------------------------

        top_indices = np.argsort(
            probabilities
        )[-3:][::-1]


        top_predictions = []

        for index in top_indices:

            index = int(index)

            if index < len(CLASS_NAMES):

                class_name = CLASS_NAMES[index]

            else:

                class_name = f"Class {index + 1}"


            top_predictions.append(
                {
                    "class_name": class_name,
                    "confidence": round(
                        float(probabilities[index]) * 100,
                        2
                    ),
                }
            )


        # ----------------------------------------------------
        # Return prediction
        # ----------------------------------------------------

        return {
            "success": True,
            "filename": file.filename,
            "prediction": predicted_class,
            "confidence": round(
                confidence * 100,
                2
            ),
            "class_index": predicted_index,
            "top_predictions": top_predictions,
        }


    # --------------------------------------------------------
    # Handle expected HTTP errors
    # --------------------------------------------------------

    except HTTPException:
        raise


    # --------------------------------------------------------
    # Handle unexpected errors
    # --------------------------------------------------------

    except Exception as e:

        print(
            "Disease prediction error:",
            repr(e)
        )

        raise HTTPException(
            status_code=500,
            detail="Failed to process disease prediction."
        )