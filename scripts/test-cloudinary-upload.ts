/**
 * Test script to upload an image to Cloudinary
 * Run with: bun scripts/test-cloudinary-upload.ts
 */

import { v2 as cloudinary } from "cloudinary";
import path from "path";

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function testUpload() {
  console.log("🚀 Testing Cloudinary upload...\n");

  // Check config
  const config = cloudinary.config();
  console.log("📋 Config:");
  console.log(`   Cloud Name: ${config.cloud_name}`);
  console.log(`   API Key: ${config.api_key ? "✓ Set" : "✗ Missing"}`);
  console.log(`   API Secret: ${config.api_secret ? "✓ Set" : "✗ Missing"}\n`);

  if (!config.cloud_name || !config.api_key || !config.api_secret) {
    console.error("❌ Missing Cloudinary configuration. Check your .env file.");
    process.exit(1);
  }

  // Upload image from public folder
  const imagePath = path.join(process.cwd(), "public", "logo.png");
  console.log(`📁 Uploading: ${imagePath}\n`);

  try {
    const result = await cloudinary.uploader.upload(imagePath, {
      folder: "keyvault/test",
      public_id: `test-upload-${Date.now()}`,
      resource_type: "image",
    });

    console.log("✅ Upload successful!\n");
    console.log("📊 Result:");
    console.log(`   Public ID: ${result.public_id}`);
    console.log(`   Format: ${result.format}`);
    console.log(`   Size: ${(result.bytes / 1024).toFixed(2)} KB`);
    console.log(`   Dimensions: ${result.width}x${result.height}`);
    console.log(`   URL: ${result.secure_url}\n`);

    // Cleanup: Delete the test image
    console.log("🧹 Cleaning up test image...");
    await cloudinary.uploader.destroy(result.public_id);
    console.log("✅ Test image deleted.\n");

    console.log("🎉 Cloudinary integration is working correctly!");
  } catch (error) {
    console.error("❌ Upload failed:", error);
    process.exit(1);
  }
}

testUpload();
