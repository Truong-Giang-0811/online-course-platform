from fastapi import FastAPI

app = FastAPI(
    title="OrbitLearn AI Service",
    description="AI services for OrbitLearn",
    version="1.0.0"
)

@app.get("/")
async def root():
    return {
        "message": "OrbitLearn AI Service is running"
    }