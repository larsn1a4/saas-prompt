from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import httpx
import base64

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Cloudflare credentials
CLOUDFLARE_ACCOUNT_ID = os.environ.get('CLOUDFLARE_ACCOUNT_ID')
CLOUDFLARE_API_TOKEN = os.environ.get('CLOUDFLARE_API_TOKEN')
CLOUDFLARE_LLAVA_URL = f"https://api.cloudflare.com/client/v4/accounts/{CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/llava-hf/llava-1.5-7b-hf"
CLOUDFLARE_FLUX_URL = f"https://api.cloudflare.com/client/v4/accounts/{CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-2-klein-9b"

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Define Models
class PromptHistory(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    image_preview: str  # Base64 thumbnail or URL
    generated_prompt: str
    model_type: str
    model_speed: str
    language: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class GeneratePromptRequest(BaseModel):
    image_base64: Optional[str] = None
    image_url: Optional[str] = None
    model_type: str = "general"
    model_speed: str = "fast"
    language: str = "en"

class GeneratePromptResponse(BaseModel):
    prompt: str
    history_id: str

class TextToImageRequest(BaseModel):
    prompt: str
    width: int = 1024
    height: int = 1024
    steps: int = 25

class TextToImageResponse(BaseModel):
    image_base64: str
    history_id: str

class ImageHistory(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    prompt: str
    image_base64: str  # Store thumbnail or first 200 chars
    width: int
    height: int
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Prompt templates based on model type
PROMPT_TEMPLATES = {
    "general": "Describe this image in detail as if you were writing a prompt for an AI image generator. Include details about the subject, style, lighting, colors, composition, and mood.",
    "nano_banana": "Generate a detailed image generation prompt for Gemini Nano Banana model. Describe the visual elements, artistic style, color palette, lighting, and atmosphere in a way suitable for AI image generation.",
    "flux": "Create a Flux-compatible image prompt. Describe the scene with precise details about subjects, environment, lighting, style, and artistic elements. Be specific and descriptive.",
    "midjourney": "Write a Midjourney-style prompt describing this image. Include style references, lighting details, color grading, composition, and artistic techniques.",
    "dalle": "Create a DALL-E optimized prompt describing this image. Focus on the main subject, background, artistic style, mood, and any unique visual elements."
}

async def fetch_image_from_url(url: str) -> bytes:
    """Fetch image from URL and return bytes"""
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.content

async def call_cloudflare_llava(image_bytes: bytes, prompt: str, max_tokens: int = 512) -> str:
    """Call Cloudflare Workers AI LLaVA model"""
    # Convert image bytes to array of integers
    image_array = list(image_bytes)
    
    payload = {
        "image": image_array,
        "prompt": prompt,
        "max_tokens": max_tokens
    }
    
    headers = {
        "Authorization": f"Bearer {CLOUDFLARE_API_TOKEN}",
        "Content-Type": "application/json"
    }
    
    async with httpx.AsyncClient(timeout=120.0) as http_client:
        response = await http_client.post(
            CLOUDFLARE_LLAVA_URL,
            json=payload,
            headers=headers
        )
        
        if response.status_code != 200:
            logger.error(f"Cloudflare API error: {response.status_code} - {response.text}")
            raise HTTPException(status_code=500, detail=f"Cloudflare API error: {response.text}")
        
        result = response.json()
        logger.info(f"Cloudflare API response: {result}")
        
        if result.get("success"):
            return result.get("result", {}).get("description", "")
        else:
            errors = result.get("errors", [])
            raise HTTPException(status_code=500, detail=f"Cloudflare API error: {errors}")

async def call_cloudflare_flux(prompt: str, width: int = 1024, height: int = 1024, steps: int = 25) -> str:
    """Call Cloudflare Workers AI Flux model for text-to-image generation"""
    headers = {
        "Authorization": f"Bearer {CLOUDFLARE_API_TOKEN}",
    }
    
    # Use multipart form data as per Cloudflare docs
    files = {
        'prompt': (None, prompt),
        'width': (None, str(width)),
        'height': (None, str(height)),
        'steps': (None, str(steps)),
    }
    
    async with httpx.AsyncClient(timeout=180.0) as http_client:
        response = await http_client.post(
            CLOUDFLARE_FLUX_URL,
            headers=headers,
            files=files
        )
        
        if response.status_code != 200:
            logger.error(f"Cloudflare Flux API error: {response.status_code} - {response.text}")
            raise HTTPException(status_code=500, detail=f"Cloudflare Flux API error: {response.text}")
        
        result = response.json()
        logger.info(f"Cloudflare Flux API response received")
        
        if result.get("success"):
            return result.get("result", {}).get("image", "")
        else:
            errors = result.get("errors", [])
            raise HTTPException(status_code=500, detail=f"Cloudflare Flux API error: {errors}")

@api_router.get("/")
async def root():
    return {"message": "Image to Prompt API"}

@api_router.post("/generate-prompt", response_model=GeneratePromptResponse)
async def generate_prompt(request: GeneratePromptRequest):
    """Generate a prompt from an uploaded image using Cloudflare Workers AI LLaVA"""
    try:
        # Get image bytes
        if request.image_base64:
            # Remove data URL prefix if present
            base64_data = request.image_base64
            if "," in base64_data:
                base64_data = base64_data.split(",")[1]
            image_bytes = base64.b64decode(base64_data)
            image_preview = request.image_base64[:200]  # Store preview
        elif request.image_url:
            image_bytes = await fetch_image_from_url(request.image_url)
            image_preview = request.image_url
        else:
            raise HTTPException(status_code=400, detail="Either image_base64 or image_url is required")
        
        # Get prompt template based on model type
        prompt_template = PROMPT_TEMPLATES.get(request.model_type, PROMPT_TEMPLATES["general"])
        
        # Adjust max_tokens based on model speed
        max_tokens = 256 if request.model_speed == "fast" else 512
        
        # Call Cloudflare LLaVA
        generated_prompt = await call_cloudflare_llava(image_bytes, prompt_template, max_tokens)
        
        # Save to history
        history_entry = PromptHistory(
            image_preview=image_preview,
            generated_prompt=generated_prompt,
            model_type=request.model_type,
            model_speed=request.model_speed,
            language=request.language
        )
        
        doc = history_entry.model_dump()
        doc['timestamp'] = doc['timestamp'].isoformat()
        await db.prompt_history.insert_one(doc)
        
        return GeneratePromptResponse(
            prompt=generated_prompt,
            history_id=history_entry.id
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating prompt: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/history", response_model=List[PromptHistory])
async def get_history(limit: int = 20):
    """Get prompt generation history"""
    history = await db.prompt_history.find(
        {},
        {"_id": 0}
    ).sort("timestamp", -1).limit(limit).to_list(limit)
    
    for entry in history:
        if isinstance(entry.get('timestamp'), str):
            entry['timestamp'] = datetime.fromisoformat(entry['timestamp'])
    
    return history

@api_router.delete("/history/{history_id}")
async def delete_history(history_id: str):
    """Delete a history entry"""
    result = await db.prompt_history.delete_one({"id": history_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="History entry not found")
    return {"message": "Deleted successfully"}

@api_router.delete("/history")
async def clear_history():
    """Clear all history"""
    await db.prompt_history.delete_many({})
    return {"message": "History cleared"}

@api_router.post("/text-to-image", response_model=TextToImageResponse)
async def text_to_image(request: TextToImageRequest):
    """Generate an image from text prompt using Cloudflare Workers AI Flux"""
    try:
        # Call Cloudflare Flux
        image_base64 = await call_cloudflare_flux(
            prompt=request.prompt,
            width=request.width,
            height=request.height,
            steps=request.steps
        )
        
        # Save to history
        history_entry = ImageHistory(
            prompt=request.prompt,
            image_base64=image_base64[:500] if len(image_base64) > 500 else image_base64,  # Store truncated for history
            width=request.width,
            height=request.height
        )
        
        doc = history_entry.model_dump()
        doc['timestamp'] = doc['timestamp'].isoformat()
        doc['full_image'] = image_base64  # Store full image separately
        await db.image_history.insert_one(doc)
        
        return TextToImageResponse(
            image_base64=image_base64,
            history_id=history_entry.id
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating image: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/image-history", response_model=List[ImageHistory])
async def get_image_history(limit: int = 20):
    """Get image generation history"""
    history = await db.image_history.find(
        {},
        {"_id": 0, "full_image": 0}
    ).sort("timestamp", -1).limit(limit).to_list(limit)
    
    for entry in history:
        if isinstance(entry.get('timestamp'), str):
            entry['timestamp'] = datetime.fromisoformat(entry['timestamp'])
    
    return history

@api_router.get("/image-history/{history_id}")
async def get_image_by_id(history_id: str):
    """Get full image by history ID"""
    entry = await db.image_history.find_one({"id": history_id}, {"_id": 0})
    if not entry:
        raise HTTPException(status_code=404, detail="Image not found")
    return {"image_base64": entry.get("full_image", entry.get("image_base64"))}

@api_router.delete("/image-history")
async def clear_image_history():
    """Clear all image history"""
    await db.image_history.delete_many({})
    return {"message": "Image history cleared"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
