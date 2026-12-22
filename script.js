
document.addEventListener("DOMContentLoaded", () => {
  const imageFile = document.getElementById("imageFile");
  const dropArea = document.getElementById("dropArea");
  const preview = document.getElementById("preview");
  const previewImage = document.getElementById("previewImage");
  const imageInfo = document.getElementById("imageInfo");

  const extractButton = document.getElementById("extractButton");
  const progressSection = document.getElementById("progressSection");
  const progressStatus = document.getElementById("progressStatus");
  const progressPercent = document.getElementById("progressPercent");
  const progressBar = document.getElementById("progressBar");

  const result = document.getElementById("result");
  const extractedText = document.getElementById("extractedText");
  const resultInfo = document.getElementById("resultInfo");

  const copyButton = document.getElementById("copyButton");
  const downloadButton = document.getElementById("downloadButton");
  const removeImage = document.getElementById("removeImage");

  let selectedFile = null;
  let previewURL = null;
  let isProcessing = false;

  // --------------------------------
  // Preview and reset functions
  // --------------------------------

  function clearPreview() {
    if (previewURL) {
      URL.revokeObjectURL(previewURL);
      previewURL = null;
    }

    previewImage.removeAttribute("src");
  }

  function resetResult() {
    result.hidden = true;
    extractedText.value = "";
    resultInfo.textContent = "";
  }

  function setProgress(status, percent) {
    const safePercent = Math.max(
      0,
      Math.min(100, Math.round(percent))
    );

    progressStatus.textContent = status;
    progressPercent.textContent = `${safePercent}%`;
    progressBar.style.width = `${safePercent}%`;
  }

  // --------------------------------
  // Load selected image
  // --------------------------------

  function loadImage(file) {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please choose a valid image file.");
      return;
    }

    if (isProcessing) return;

    selectedFile = file;
    resetResult();
    clearPreview();

    previewURL = URL.createObjectURL(file);
    previewImage.src = previewURL;

    previewImage.onload = () => {
      imageInfo.textContent =
        `${previewImage.naturalWidth} × ${previewImage.naturalHeight} pixels · ${(file.size / 1024).toFixed(1)} KB`;
    };

    preview.hidden = false;
    extractButton.disabled = false;
    progressSection.hidden = true;
  }

  imageFile.addEventListener("change", (event) => {
    loadImage(event.target.files[0]);
  });

  // --------------------------------
  // Drag and drop
  // --------------------------------

  dropArea.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropArea.classList.add("dragover");
  });

  dropArea.addEventListener("dragleave", () => {
    dropArea.classList.remove("dragover");
  });

  dropArea.addEventListener("drop", (event) => {
    event.preventDefault();
    dropArea.classList.remove("dragover");

    const file = event.dataTransfer.files[0];

    if (!file) return;

    const transfer = new DataTransfer();
    transfer.items.add(file);
    imageFile.files = transfer.files;

    loadImage(file);
  });

  // --------------------------------
  // Image preprocessing
  // --------------------------------

  async function preprocessImage(file) {
    const bitmap = await createImageBitmap(file);

    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const largestSide = Math.max(originalWidth, originalHeight);

    let scale = 1;

    if (largestSide < 1800) {
      scale = Math.min(2.5, 1800 / largestSide);
    } else if (largestSide > 3000) {
      scale = 3000 / largestSide;
    }

    const canvas = document.createElement("canvas");

    canvas.width = Math.round(originalWidth * scale);
    canvas.height = Math.round(originalHeight * scale);

    const context = canvas.getContext("2d", {
      willReadFrequently: true
    });

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.drawImage(
      bitmap,
      0,
      0,
      canvas.width,
      canvas.height
    );

    bitmap.close();

    // Improve contrast and convert to grayscale.
    const imageData = context.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );

    const pixels = imageData.data;
    const contrast = 1.3;

    for (let i = 0; i < pixels.length; i += 4) {
      const gray =
        0.299 * pixels[i] +
        0.587 * pixels[i + 1] +
        0.114 * pixels[i + 2];

      const enhanced = Math.max(
        0,
        Math.min(
          255,
          contrast * (gray - 128) + 128
        )
      );

      pixels[i] = enhanced;
      pixels[i + 1] = enhanced;
      pixels[i + 2] = enhanced;
    }

    context.putImageData(imageData, 0, 0);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Could not process the image."));
        }
      }, "image/png");
    });
  }

  // --------------------------------
  // Organize OCR layout
  // --------------------------------

  function organizeOCRResult(data) {
    const lines = [];

    if (data.blocks && data.blocks.length) {
      data.blocks.forEach((block) => {
        if (!block.paragraphs) return;

        block.paragraphs.forEach((paragraph) => {
          if (!paragraph.lines) return;

          paragraph.lines.forEach((line) => {
            const words = (line.words || [])
              .sort((a, b) => a.bbox.x0 - b.bbox.x0)
              .map((word) => word.text)
              .filter(Boolean);

            const text = words.join(" ").trim();

            if (!text) return;

            lines.push({
              text,
              x0: line.bbox.x0,
              y0: line.bbox.y0,
              y1: line.bbox.y1,
              height: line.bbox.y1 - line.bbox.y0
            });
          });
        });
      });
    }

    // Use standard OCR output if layout data is unavailable.
    if (!lines.length) {
      return (data.text || "").trim();
    }

    // Sort recognized lines from top to bottom.
    lines.sort((a, b) => {
      const verticalDifference = a.y0 - b.y0;

      if (Math.abs(verticalDifference) < 8) {
        return a.x0 - b.x0;
      }

      return verticalDifference;
    });

    const output = [];
    let previousLine = null;

    lines.forEach((line) => {
      if (previousLine) {
        const gap = line.y0 - previousLine.y1;

        const averageHeight =
          (line.height + previousLine.height) / 2;

        // Add a blank line between clearly separated sections.
        if (gap > averageHeight * 1.5) {
          output.push("");
        }
      }

      output.push(line.text);
      previousLine = line;
    });

    return output.join("\n").trim();
  }

  // --------------------------------
  // OCR extraction
  // --------------------------------

  extractButton.addEventListener("click", async () => {
    if (!selectedFile || isProcessing) {
      if (!selectedFile) {
        alert("Please upload an image first.");
      }
      return;
    }

    if (
      typeof Tesseract === "undefined" ||
      typeof Tesseract.createWorker !== "function"
    ) {
      alert(
        "OCR library could not load. Please refresh the page and try again."
      );
      return;
    }

    isProcessing = true;
    extractButton.disabled = true;
    extractButton.textContent = "Extracting Text...";
    progressSection.hidden = false;
    result.hidden = true;

    let worker = null;

    setProgress("Preparing image...", 2);

    try {
      // Improve the image before OCR.
      const processedImage = await preprocessImage(selectedFile);

      setProgress("Starting OCR engine...", 10);

      // Create an English OCR worker.
      worker = await Tesseract.createWorker("eng", 1, {
        logger: (message) => {
          if (!message.status) return;

          const status = message.status
            .replace(/_/g, " ")
            .replace(/\b\w/g, (char) => char.toUpperCase());

          const progress = message.progress || 0;

          // Reserve the final 5% for result formatting.
          const percent = 10 + progress * 85;

          setProgress(status, percent);
        }
      });

      // Sparse text mode works well for banners and mixed layouts.
      await worker.setParameters({
        tessedit_pageseg_mode: "11",
        preserve_interword_spaces: "1"
      });

      setProgress("Recognizing text...", 15);

      const response = await worker.recognize(processedImage);

      const organizedText = organizeOCRResult(response.data);

      extractedText.value = organizedText;

      result.hidden = false;

      if (organizedText) {
        const wordCount = organizedText.split(/\s+/).length;

        resultInfo.textContent =
          `Successfully extracted approximately ${wordCount} words. Review and edit the text before copying or downloading.`;

        setProgress("Text extraction complete!", 100);
      } else {
        resultInfo.textContent =
          "No readable text was detected. Try a clearer image with larger, sharper text.";

        setProgress("Processing complete. No text detected.", 100);
      }

    } catch (error) {
      console.error("OCR error:", error);

      alert(
        "Text extraction failed. Please refresh the page and try again."
      );

      progressSection.hidden = true;

    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch (error) {
          console.error("OCR worker cleanup error:", error);
        }
      }

      isProcessing = false;
      extractButton.disabled = !selectedFile;
      extractButton.innerHTML = 'Extract Text <span>→</span>';
    }
  });

  // --------------------------------
  // Copy extracted text
  // --------------------------------

  copyButton.addEventListener("click", async () => {
    const text = extractedText.value;

    if (!text.trim()) {
      alert("There is no text to copy.");
      return;
    }

    try {
      await navigator.clipboard.writeText(text);

      copyButton.textContent = "Copied! ✓";

      setTimeout(() => {
        copyButton.textContent = "Copy Text";
      }, 1800);

    } catch (error) {
      extractedText.focus();
      extractedText.select();

      const copied = document.execCommand("copy");

      if (copied) {
        copyButton.textContent = "Copied! ✓";

        setTimeout(() => {
          copyButton.textContent = "Copy Text";
        }, 1800);
      } else {
        alert("Please select and copy the text manually.");
      }
    }
  });

  // --------------------------------
  // Download extracted text
  // --------------------------------

  downloadButton.addEventListener("click", () => {
    const text = extractedText.value;

    if (!text.trim()) {
      alert("There is no text to download.");
      return;
    }

    const blob = new Blob(
      [text],
      { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "extracted-text.txt";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  });

  // --------------------------------
  // Remove selected image
  // --------------------------------

  removeImage.addEventListener("click", () => {
    if (isProcessing) return;

    selectedFile = null;
    imageFile.value = "";

    clearPreview();
    resetResult();

    preview.hidden = true;
    progressSection.hidden = true;

    extractButton.disabled = true;
  });

  // --------------------------------
  // Cleanup
  // --------------------------------

  window.addEventListener("beforeunload", clearPreview);
});
