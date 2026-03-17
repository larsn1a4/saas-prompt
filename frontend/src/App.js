import React, { useState, useCallback, useEffect } from "react";
import "@/App.css";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import { Toaster, toast } from "sonner";
import { 
  UploadCloud, 
  Image as ImageIcon, 
  Link2, 
  Sparkles, 
  Copy, 
  Clock, 
  Loader2, 
  Trash2,
  Check,
  Type,
  Download,
  Wand2
} from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Model options for Image-to-Prompt
const MODEL_OPTIONS = [
  { value: "general", label: "General Prompt", description: "General prompt for all models" },
  { value: "nano_banana", label: "Nano Banana", description: "Optimized for Nano Banana image generation" },
  { value: "flux", label: "Flux", description: "Optimized for Flux AI models" },
  { value: "midjourney", label: "Midjourney", description: "Midjourney style prompts" },
  { value: "dalle", label: "DALL-E", description: "DALL-E optimized prompts" },
];

// Language options
const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "zh", label: "Chinese" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "ja", label: "Japanese" },
];

// Image size presets
const SIZE_PRESETS = [
  { value: "1024x1024", label: "Square (1024×1024)", width: 1024, height: 1024 },
  { value: "1024x768", label: "Landscape (1024×768)", width: 1024, height: 768 },
  { value: "768x1024", label: "Portrait (768×1024)", width: 768, height: 1024 },
  { value: "512x512", label: "Small (512×512)", width: 512, height: 512 },
];

function App() {
  // Main tab state
  const [mainTab, setMainTab] = useState("image-to-prompt");
  
  // Image-to-Prompt states
  const [inputMode, setInputMode] = useState("upload");
  const [imageUrl, setImageUrl] = useState("");
  const [uploadedImage, setUploadedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [modelType, setModelType] = useState("general");
  const [modelSpeed, setModelSpeed] = useState("fast");
  const [language, setLanguage] = useState("en");
  const [generatedPrompt, setGeneratedPrompt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [copied, setCopied] = useState(false);

  // Text-to-Image states
  const [textPrompt, setTextPrompt] = useState("");
  const [imageSize, setImageSize] = useState("1024x1024");
  const [steps, setSteps] = useState(25);
  const [generatedImage, setGeneratedImage] = useState(null);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageHistory, setImageHistory] = useState([]);

  // Fetch history on mount and tab change
  useEffect(() => {
    if (mainTab === "image-to-prompt") {
      fetchHistory();
    } else {
      fetchImageHistory();
    }
  }, [mainTab]);

  const fetchHistory = async () => {
    try {
      const response = await axios.get(`${API}/history`);
      setHistory(response.data);
    } catch (error) {
      console.error("Failed to fetch history:", error);
    }
  };

  const fetchImageHistory = async () => {
    try {
      const response = await axios.get(`${API}/image-history`);
      setImageHistory(response.data);
    } catch (error) {
      console.error("Failed to fetch image history:", error);
    }
  };

  const handleFileUpload = useCallback((file) => {
    if (!file) return;
    
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setUploadedImage(e.target.result);
      setImagePreview(e.target.result);
      setImageUrl("");
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    handleFileUpload(file);
  }, [handleFileUpload]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleUrlSubmit = useCallback(() => {
    if (imageUrl) {
      setImagePreview(imageUrl);
      setUploadedImage(null);
    }
  }, [imageUrl]);

  const generatePrompt = async () => {
    if (!uploadedImage && !imageUrl) {
      toast.error("Please upload an image or provide an image URL");
      return;
    }

    setIsLoading(true);
    try {
      const payload = {
        model_type: modelType,
        model_speed: modelSpeed,
        language: language,
      };

      if (uploadedImage) {
        payload.image_base64 = uploadedImage;
      } else if (imageUrl) {
        payload.image_url = imageUrl;
      }

      const response = await axios.post(`${API}/generate-prompt`, payload);
      setGeneratedPrompt(response.data.prompt);
      toast.success("Prompt generated successfully!");
      fetchHistory();
    } catch (error) {
      console.error("Failed to generate prompt:", error);
      toast.error(error.response?.data?.detail || "Failed to generate prompt");
    } finally {
      setIsLoading(false);
    }
  };

  const generateImage = async () => {
    if (!textPrompt.trim()) {
      toast.error("Please enter a prompt");
      return;
    }

    setIsGeneratingImage(true);
    setGeneratedImage(null);
    
    try {
      const sizePreset = SIZE_PRESETS.find(s => s.value === imageSize);
      const payload = {
        prompt: textPrompt,
        width: sizePreset?.width || 1024,
        height: sizePreset?.height || 1024,
        steps: steps,
      };

      const response = await axios.post(`${API}/text-to-image`, payload);
      setGeneratedImage(response.data.image_base64);
      toast.success("Image generated successfully!");
      fetchImageHistory();
    } catch (error) {
      console.error("Failed to generate image:", error);
      toast.error(error.response?.data?.detail || "Failed to generate image");
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const copyToClipboard = async (text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast.error("Failed to copy");
    }
  };

  const downloadImage = () => {
    if (!generatedImage) return;
    const link = document.createElement("a");
    link.href = `data:image/png;base64,${generatedImage}`;
    link.download = `flux-generated-${Date.now()}.png`;
    link.click();
    toast.success("Image downloaded!");
  };

  const clearHistory = async () => {
    try {
      await axios.delete(`${API}/history`);
      setHistory([]);
      toast.success("History cleared");
    } catch (error) {
      toast.error("Failed to clear history");
    }
  };

  const clearImageHistory = async () => {
    try {
      await axios.delete(`${API}/image-history`);
      setImageHistory([]);
      toast.success("Image history cleared");
    } catch (error) {
      toast.error("Failed to clear history");
    }
  };

  const loadFromHistory = (entry) => {
    setGeneratedPrompt(entry.generated_prompt);
    setModelType(entry.model_type);
    setModelSpeed(entry.model_speed);
    setLanguage(entry.language);
    if (entry.image_preview.startsWith("http")) {
      setImageUrl(entry.image_preview);
      setImagePreview(entry.image_preview);
      setUploadedImage(null);
    }
  };

  const loadFromImageHistory = async (entry) => {
    setTextPrompt(entry.prompt);
    try {
      const response = await axios.get(`${API}/image-history/${entry.id}`);
      setGeneratedImage(response.data.image_base64);
    } catch (error) {
      console.error("Failed to load image:", error);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA]" data-testid="app-container">
      <Toaster position="top-center" richColors />
      
      {/* Header */}
      <header className="border-b border-zinc-100 bg-white/80 backdrop-blur-sm sticky top-0 z-50" data-testid="header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-zinc-900 rounded-lg flex items-center justify-center">
              <ImageIcon className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-lg tracking-tight" data-testid="logo-text">Image to Prompt</span>
          </div>
          <nav className="hidden md:flex items-center gap-6">
            <a href="/" className="text-sm text-zinc-600 hover:text-zinc-900 transition-colors">Home</a>
            <span className="text-sm text-zinc-600">Tools</span>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-12 md:py-16 text-center" data-testid="hero-section">
        <div className="max-w-3xl mx-auto px-4">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-zinc-900 mb-4">
            {mainTab === "image-to-prompt" ? "Image to Prompt" : "Text to Image"}
          </h1>
          <p className="text-lg text-zinc-500 mb-6">
            {mainTab === "image-to-prompt" 
              ? "Upload your image, and it will be converted to a prompt in just seconds."
              : "Enter your prompt, and generate stunning images with Flux AI."}
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <span className="px-3 py-1 text-xs font-medium bg-emerald-50 text-emerald-600 rounded-full">100% FREE</span>
            <span className="px-3 py-1 text-xs font-medium bg-amber-50 text-amber-600 rounded-full">NO LOGIN REQUIRED</span>
            <span className="px-3 py-1 text-xs font-medium bg-violet-50 text-violet-600 rounded-full">UNLIMITED GENERATIONS</span>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16" data-testid="main-content">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Editor Area */}
          <div className="lg:col-span-8 space-y-6">
            {/* Main Tabs */}
            <Tabs value={mainTab} onValueChange={setMainTab} className="w-full">
              <TabsList className="w-full grid grid-cols-2 h-12 bg-zinc-100 p-1 rounded-xl">
                <TabsTrigger 
                  value="image-to-prompt" 
                  className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
                  data-testid="tab-image-to-prompt"
                >
                  <ImageIcon className="w-4 h-4 mr-2" />
                  Image to Prompt
                </TabsTrigger>
                <TabsTrigger 
                  value="text-to-image" 
                  className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm"
                  data-testid="tab-text-to-image"
                >
                  <Wand2 className="w-4 h-4 mr-2" />
                  Text to Image
                </TabsTrigger>
              </TabsList>

              {/* Image to Prompt Tab */}
              <TabsContent value="image-to-prompt" className="mt-6">
                <Card className="border-zinc-200 shadow-sm" data-testid="editor-card">
                  <CardContent className="p-6 md:p-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* Left Column - Input */}
                      <div className="space-y-6">
                        <div>
                          <h3 className="text-lg font-semibold mb-4">Input Image</h3>
                          
                          {/* Upload/URL Tabs */}
                          <Tabs value={inputMode} onValueChange={setInputMode} className="w-full">
                            <TabsList className="w-full grid grid-cols-2 h-10 bg-zinc-100 p-1 rounded-lg mb-4">
                              <TabsTrigger 
                                value="upload" 
                                className="rounded-md text-sm data-[state=active]:bg-white"
                                data-testid="input-tab-upload"
                              >
                                <UploadCloud className="w-4 h-4 mr-2" />
                                Upload File
                              </TabsTrigger>
                              <TabsTrigger 
                                value="url" 
                                className="rounded-md text-sm data-[state=active]:bg-white"
                                data-testid="input-tab-url"
                              >
                                <Link2 className="w-4 h-4 mr-2" />
                                Image URL
                              </TabsTrigger>
                            </TabsList>

                            <TabsContent value="upload" className="mt-0">
                              <div
                                className={`upload-zone border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer min-h-[200px] ${
                                  isDragOver ? "drag-over border-zinc-900 bg-zinc-50" : "border-zinc-300 bg-zinc-50/50"
                                }`}
                                onDrop={handleDrop}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onClick={() => document.getElementById("file-input").click()}
                                data-testid="upload-zone"
                              >
                                <input
                                  id="file-input"
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handleFileUpload(e.target.files[0])}
                                  data-testid="file-input"
                                />
                                {imagePreview && inputMode === "upload" ? (
                                  <img 
                                    src={imagePreview} 
                                    alt="Preview" 
                                    className="max-h-40 max-w-full rounded-lg object-contain"
                                    data-testid="image-preview"
                                  />
                                ) : (
                                  <>
                                    <UploadCloud className="w-10 h-10 text-zinc-400 mb-3" />
                                    <p className="text-sm text-zinc-500">Select or drag the image</p>
                                  </>
                                )}
                              </div>
                            </TabsContent>

                            <TabsContent value="url" className="mt-0">
                              <div className="space-y-3">
                                <div className="flex gap-2">
                                  <Input
                                    placeholder="https://example.com/image.jpg"
                                    value={imageUrl}
                                    onChange={(e) => setImageUrl(e.target.value)}
                                    className="h-11"
                                    data-testid="url-input"
                                  />
                                  <Button 
                                    variant="outline" 
                                    onClick={handleUrlSubmit}
                                    className="h-11 px-4"
                                    data-testid="url-submit-btn"
                                  >
                                    Load
                                  </Button>
                                </div>
                                {imagePreview && inputMode === "url" && (
                                  <div className="border rounded-xl p-4 bg-zinc-50">
                                    <img 
                                      src={imagePreview} 
                                      alt="Preview" 
                                      className="max-h-40 max-w-full mx-auto rounded-lg object-contain"
                                      data-testid="url-image-preview"
                                    />
                                  </div>
                                )}
                              </div>
                            </TabsContent>
                          </Tabs>
                        </div>

                        {/* Model Selection */}
                        <div>
                          <label className="text-sm font-medium text-zinc-700 mb-2 block">Select AI Model</label>
                          <Select value={modelType} onValueChange={setModelType}>
                            <SelectTrigger className="h-11" data-testid="model-select">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {MODEL_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  <div className="flex flex-col">
                                    <span className="font-medium">{option.label}</span>
                                    <span className="text-xs text-zinc-500">{option.description}</span>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Model Speed */}
                        <div>
                          <label className="text-sm font-medium text-zinc-700 mb-2 block">Model Speed</label>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              onClick={() => setModelSpeed("fast")}
                              className={`p-3 rounded-xl border-2 transition-all ${
                                modelSpeed === "fast"
                                  ? "border-zinc-900 bg-zinc-50"
                                  : "border-zinc-200 hover:border-zinc-300"
                              }`}
                              data-testid="speed-fast"
                            >
                              <div className="font-medium text-sm">Fast</div>
                              <div className="text-xs text-zinc-500">Faster speed, stable quality</div>
                            </button>
                            <button
                              onClick={() => setModelSpeed("advance")}
                              className={`p-3 rounded-xl border-2 transition-all ${
                                modelSpeed === "advance"
                                  ? "border-zinc-900 bg-zinc-50"
                                  : "border-zinc-200 hover:border-zinc-300"
                              }`}
                              data-testid="speed-advance"
                            >
                              <div className="font-medium text-sm">Advance</div>
                              <div className="text-xs text-zinc-500">Higher quality, more detailed</div>
                            </button>
                          </div>
                        </div>

                        {/* Language */}
                        <div>
                          <label className="text-sm font-medium text-zinc-700 mb-2 block">Output Language</label>
                          <Select value={language} onValueChange={setLanguage}>
                            <SelectTrigger className="h-11" data-testid="language-select">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {LANGUAGE_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-zinc-500 mt-1">
                            The major models currently offer the most friendly support for English Prompt.
                          </p>
                        </div>

                        {/* Generate Button */}
                        <Button
                          onClick={generatePrompt}
                          disabled={isLoading || (!uploadedImage && !imageUrl)}
                          className="w-full h-12 text-base generate-btn bg-zinc-900 hover:bg-zinc-800 text-white"
                          data-testid="generate-btn"
                        >
                          {isLoading ? (
                            <>
                              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-5 h-5 mr-2" />
                              Generate Prompt
                            </>
                          )}
                        </Button>
                      </div>

                      {/* Right Column - Output */}
                      <div className="space-y-4">
                        <h3 className="text-lg font-semibold">Generated Prompt</h3>
                        <div 
                          className="prompt-output border border-zinc-200 rounded-xl p-4 min-h-[300px] relative"
                          data-testid="prompt-output"
                        >
                          {generatedPrompt ? (
                            <>
                              <pre className="whitespace-pre-wrap text-sm text-zinc-700 font-mono leading-relaxed">
                                {generatedPrompt}
                              </pre>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => copyToClipboard(generatedPrompt)}
                                className="absolute top-3 right-3"
                                data-testid="copy-btn"
                              >
                                {copied ? (
                                  <Check className="w-4 h-4 text-emerald-600" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </Button>
                            </>
                          ) : (
                            <div className="flex items-center justify-center h-full text-zinc-400 text-sm">
                              The prompt will be displayed in the output box after the generation is complete.
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Text to Image Tab */}
              <TabsContent value="text-to-image" className="mt-6">
                <Card className="border-zinc-200 shadow-sm" data-testid="text-to-image-card">
                  <CardContent className="p-6 md:p-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* Left Column - Input */}
                      <div className="space-y-6">
                        <div>
                          <h3 className="text-lg font-semibold mb-4">Text Prompt</h3>
                          <Textarea
                            placeholder="A majestic mountain landscape at sunset with golden clouds, realistic photography style, 8K resolution..."
                            value={textPrompt}
                            onChange={(e) => setTextPrompt(e.target.value)}
                            className="min-h-[150px] resize-none"
                            data-testid="text-prompt-input"
                          />
                          <p className="text-xs text-zinc-500 mt-2">
                            Be descriptive! Include style, mood, lighting, and details for best results.
                          </p>
                        </div>

                        {/* Image Size */}
                        <div>
                          <label className="text-sm font-medium text-zinc-700 mb-2 block">Image Size</label>
                          <Select value={imageSize} onValueChange={setImageSize}>
                            <SelectTrigger className="h-11" data-testid="size-select">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {SIZE_PRESETS.map((preset) => (
                                <SelectItem key={preset.value} value={preset.value}>
                                  {preset.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Steps Slider */}
                        <div>
                          <label className="text-sm font-medium text-zinc-700 mb-2 block">
                            Quality Steps: {steps}
                          </label>
                          <Slider
                            value={[steps]}
                            onValueChange={(value) => setSteps(value[0])}
                            min={10}
                            max={50}
                            step={5}
                            className="w-full"
                            data-testid="steps-slider"
                          />
                          <div className="flex justify-between text-xs text-zinc-500 mt-1">
                            <span>Fast (10)</span>
                            <span>Quality (50)</span>
                          </div>
                        </div>

                        {/* Generate Button */}
                        <Button
                          onClick={generateImage}
                          disabled={isGeneratingImage || !textPrompt.trim()}
                          className="w-full h-12 text-base generate-btn bg-zinc-900 hover:bg-zinc-800 text-white"
                          data-testid="generate-image-btn"
                        >
                          {isGeneratingImage ? (
                            <>
                              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                              Generating Image...
                            </>
                          ) : (
                            <>
                              <Wand2 className="w-5 h-5 mr-2" />
                              Generate Image
                            </>
                          )}
                        </Button>

                        <p className="text-xs text-zinc-500 text-center">
                          Powered by Cloudflare Flux 2 Klein 9B Model
                        </p>
                      </div>

                      {/* Right Column - Output */}
                      <div className="space-y-4">
                        <h3 className="text-lg font-semibold">Generated Image</h3>
                        <div 
                          className="border border-zinc-200 rounded-xl p-4 min-h-[300px] relative bg-zinc-50/50 flex items-center justify-center"
                          data-testid="image-output"
                        >
                          {generatedImage ? (
                            <div className="relative w-full">
                              <img 
                                src={`data:image/png;base64,${generatedImage}`}
                                alt="Generated"
                                className="w-full rounded-lg"
                                data-testid="generated-image"
                              />
                              <div className="absolute top-3 right-3 flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={downloadImage}
                                  className="bg-white/90 backdrop-blur-sm"
                                  data-testid="download-btn"
                                >
                                  <Download className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          ) : isGeneratingImage ? (
                            <div className="text-center">
                              <Loader2 className="w-12 h-12 text-zinc-300 mx-auto mb-4 animate-spin" />
                              <p className="text-sm text-zinc-500">Generating your image...</p>
                              <p className="text-xs text-zinc-400 mt-1">This may take up to 60 seconds</p>
                            </div>
                          ) : (
                            <div className="text-center text-zinc-400">
                              <ImageIcon className="w-12 h-12 mx-auto mb-3 opacity-50" />
                              <p className="text-sm">Your generated image will appear here</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>

          {/* History Sidebar */}
          <div className="lg:col-span-4" data-testid="history-sidebar">
            <Card className="border-zinc-200 shadow-sm sticky top-24">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    {mainTab === "image-to-prompt" ? "Prompt History" : "Image History"}
                  </CardTitle>
                  {((mainTab === "image-to-prompt" && history.length > 0) || 
                    (mainTab === "text-to-image" && imageHistory.length > 0)) && (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={mainTab === "image-to-prompt" ? clearHistory : clearImageHistory}
                      className="text-zinc-500 hover:text-zinc-700"
                      data-testid="clear-history-btn"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <ScrollArea className="h-[400px]">
                  {mainTab === "image-to-prompt" ? (
                    // Prompt History
                    history.length === 0 ? (
                      <div className="text-center py-8 text-zinc-400 text-sm">
                        No history yet. Generate your first prompt!
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {history.map((entry, index) => (
                          <div
                            key={entry.id || index}
                            className="history-card p-3 border border-zinc-100 rounded-xl cursor-pointer hover:bg-zinc-50 transition-all"
                            onClick={() => loadFromHistory(entry)}
                            data-testid={`history-item-${index}`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="w-12 h-12 bg-zinc-100 rounded-lg flex-shrink-0 overflow-hidden">
                                {entry.image_preview && entry.image_preview.startsWith("http") ? (
                                  <img 
                                    src={entry.image_preview} 
                                    alt="Preview" 
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <ImageIcon className="w-5 h-5 text-zinc-400" />
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs text-zinc-500 mb-1 capitalize">
                                  {entry.model_type?.replace("_", " ")} • {entry.model_speed}
                                </p>
                                <p className="text-sm text-zinc-700 line-clamp-2">
                                  {entry.generated_prompt?.slice(0, 100)}...
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  ) : (
                    // Image History
                    imageHistory.length === 0 ? (
                      <div className="text-center py-8 text-zinc-400 text-sm">
                        No images generated yet. Create your first image!
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {imageHistory.map((entry, index) => (
                          <div
                            key={entry.id || index}
                            className="history-card p-3 border border-zinc-100 rounded-xl cursor-pointer hover:bg-zinc-50 transition-all"
                            onClick={() => loadFromImageHistory(entry)}
                            data-testid={`image-history-item-${index}`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="w-12 h-12 bg-zinc-100 rounded-lg flex-shrink-0 overflow-hidden flex items-center justify-center">
                                <Wand2 className="w-5 h-5 text-zinc-400" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs text-zinc-500 mb-1">
                                  {entry.width}×{entry.height}
                                </p>
                                <p className="text-sm text-zinc-700 line-clamp-2">
                                  {entry.prompt?.slice(0, 80)}...
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-100 py-6 text-center text-sm text-zinc-500">
        <p>Powered by Cloudflare Workers AI • LLaVA & Flux Models</p>
      </footer>
    </div>
  );
}

export default App;
