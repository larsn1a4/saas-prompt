#!/usr/bin/env python3

import requests
import sys
import base64
import json
from datetime import datetime
from typing import Optional

class ImageToPromptAPITester:
    def __init__(self, base_url="https://cf-vision-saas.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_base = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.history_id = None
        
        # Test image URL for testing
        self.test_image_url = "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e"

    def log_test(self, name: str, status: str, details: str = ""):
        """Log test results"""
        self.tests_run += 1
        if status == "PASS":
            self.tests_passed += 1
            print(f"✅ {name}: PASSED {details}")
        else:
            print(f"❌ {name}: FAILED {details}")

    def test_root_endpoint(self):
        """Test GET /api/ endpoint"""
        try:
            response = requests.get(f"{self.api_base}/", timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("message") == "Image to Prompt API":
                    self.log_test("Root Endpoint", "PASS", f"- Status: {response.status_code}, Message: {data['message']}")
                    return True
                else:
                    self.log_test("Root Endpoint", "FAIL", f"- Unexpected message: {data}")
                    return False
            else:
                self.log_test("Root Endpoint", "FAIL", f"- Status: {response.status_code}, Response: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Root Endpoint", "FAIL", f"- Error: {str(e)}")
            return False

    def test_generate_prompt_with_url(self):
        """Test POST /api/generate-prompt with image URL"""
        try:
            payload = {
                "image_url": self.test_image_url,
                "model_type": "general",
                "model_speed": "fast",
                "language": "en"
            }
            
            print(f"🔍 Testing generate prompt with URL: {self.test_image_url}")
            response = requests.post(
                f"{self.api_base}/generate-prompt", 
                json=payload, 
                timeout=60  # Allow more time for AI generation
            )
            
            if response.status_code == 200:
                data = response.json()
                if "prompt" in data and "history_id" in data:
                    self.history_id = data["history_id"]  # Save for history tests
                    prompt_length = len(data["prompt"])
                    self.log_test("Generate Prompt (URL)", "PASS", 
                                f"- Generated prompt length: {prompt_length} chars")
                    return True
                else:
                    self.log_test("Generate Prompt (URL)", "FAIL", 
                                f"- Missing required fields in response: {data}")
                    return False
            else:
                self.log_test("Generate Prompt (URL)", "FAIL", 
                            f"- Status: {response.status_code}, Response: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Generate Prompt (URL)", "FAIL", f"- Error: {str(e)}")
            return False

    def test_generate_prompt_different_models(self):
        """Test different model types"""
        models = ["general", "flux", "midjourney", "dalle", "nano_banana"]
        success_count = 0
        
        for model in models:
            try:
                payload = {
                    "image_url": self.test_image_url,
                    "model_type": model,
                    "model_speed": "fast",
                    "language": "en"
                }
                
                response = requests.post(
                    f"{self.api_base}/generate-prompt", 
                    json=payload, 
                    timeout=60
                )
                
                if response.status_code == 200:
                    data = response.json()
                    if "prompt" in data and len(data["prompt"]) > 0:
                        success_count += 1
                        self.log_test(f"Model {model}", "PASS", 
                                    f"- Generated {len(data['prompt'])} char prompt")
                    else:
                        self.log_test(f"Model {model}", "FAIL", "- Empty prompt generated")
                else:
                    self.log_test(f"Model {model}", "FAIL", 
                                f"- Status: {response.status_code}")
                    
            except Exception as e:
                self.log_test(f"Model {model}", "FAIL", f"- Error: {str(e)}")
        
        return success_count >= 3  # Pass if at least 3 models work

    def test_generate_prompt_speed_options(self):
        """Test different speed options"""
        speeds = ["fast", "advance"]
        success_count = 0
        
        for speed in speeds:
            try:
                payload = {
                    "image_url": self.test_image_url,
                    "model_type": "general",
                    "model_speed": speed,
                    "language": "en"
                }
                
                response = requests.post(
                    f"{self.api_base}/generate-prompt", 
                    json=payload, 
                    timeout=80  # More time for advance mode
                )
                
                if response.status_code == 200:
                    data = response.json()
                    if "prompt" in data and len(data["prompt"]) > 0:
                        success_count += 1
                        self.log_test(f"Speed {speed}", "PASS", 
                                    f"- Generated {len(data['prompt'])} char prompt")
                    else:
                        self.log_test(f"Speed {speed}", "FAIL", "- Empty prompt generated")
                else:
                    self.log_test(f"Speed {speed}", "FAIL", 
                                f"- Status: {response.status_code}")
                    
            except Exception as e:
                self.log_test(f"Speed {speed}", "FAIL", f"- Error: {str(e)}")
        
        return success_count == 2  # Both should work

    def test_get_history(self):
        """Test GET /api/history endpoint"""
        try:
            response = requests.get(f"{self.api_base}/history", timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    self.log_test("Get History", "PASS", 
                                f"- Retrieved {len(data)} history entries")
                    return len(data) > 0  # Should have entries from previous tests
                else:
                    self.log_test("Get History", "FAIL", "- Response is not a list")
                    return False
            else:
                self.log_test("Get History", "FAIL", 
                            f"- Status: {response.status_code}, Response: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Get History", "FAIL", f"- Error: {str(e)}")
            return False

    def test_clear_history(self):
        """Test DELETE /api/history endpoint"""
        try:
            response = requests.delete(f"{self.api_base}/history", timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                if "message" in data:
                    self.log_test("Clear History", "PASS", f"- {data['message']}")
                    return True
                else:
                    self.log_test("Clear History", "FAIL", f"- Unexpected response: {data}")
                    return False
            else:
                self.log_test("Clear History", "FAIL", 
                            f"- Status: {response.status_code}, Response: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Clear History", "FAIL", f"- Error: {str(e)}")
            return False

    def test_error_handling(self):
        """Test error handling with invalid requests"""
        test_cases = [
            {
                "name": "No image provided",
                "payload": {"model_type": "general"},
                "expected_status": 400
            },
            {
                "name": "Invalid image URL", 
                "payload": {"image_url": "invalid-url", "model_type": "general"},
                "expected_status": 500
            }
        ]
        
        success_count = 0
        for case in test_cases:
            try:
                response = requests.post(
                    f"{self.api_base}/generate-prompt", 
                    json=case["payload"], 
                    timeout=30
                )
                
                if response.status_code >= 400:  # Should be an error
                    success_count += 1
                    self.log_test(f"Error: {case['name']}", "PASS", 
                                f"- Correctly returned status {response.status_code}")
                else:
                    self.log_test(f"Error: {case['name']}", "FAIL", 
                                f"- Should have failed but got status {response.status_code}")
                    
            except Exception as e:
                self.log_test(f"Error: {case['name']}", "FAIL", f"- Exception: {str(e)}")
        
        return success_count >= 1

    def run_all_tests(self):
        """Run all backend tests"""
        print("🚀 Starting Image-to-Prompt API Backend Tests")
        print(f"📍 Testing against: {self.base_url}")
        print("="*60)
        
        # Test basic connectivity first
        if not self.test_root_endpoint():
            print("❌ Root endpoint failed - stopping tests")
            return False
            
        # Test core functionality
        self.test_generate_prompt_with_url()
        self.test_generate_prompt_different_models()
        self.test_generate_prompt_speed_options()
        
        # Test history functionality 
        self.test_get_history()
        self.test_clear_history()
        
        # Test error handling
        self.test_error_handling()
        
        # Summary
        print("="*60)
        print(f"📊 Backend Test Results: {self.tests_passed}/{self.tests_run} tests passed")
        success_rate = (self.tests_passed / self.tests_run) * 100 if self.tests_run > 0 else 0
        print(f"📈 Success Rate: {success_rate:.1f}%")
        
        return self.tests_passed >= (self.tests_run * 0.7)  # 70% pass rate

def main():
    tester = ImageToPromptAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())