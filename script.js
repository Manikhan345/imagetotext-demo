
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
    const safePercent = Math.max(0, Math.min(100, Math.round(percent)));

    progressStatus.textContent = status;
    progressPercent.textContent = `${safePercent}%`;
    progressBar.style.width = `${safePercent}%`;
  }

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

  extractButton.addEventListener("click", async () => {
    if (!selectedFile || isProcessing) {
      if (!selectedFile) {
        alert("Please upload an image first.");
      }
      return;
    }

    if (typeof Tesseract === "undefined") {
      alert("OCR library could not load. Please refresh the page and try again.");
      return;
    }

    isProcessing = true;
    extractButton.disabled = true;
    extractButton.textContent = "Extracting Text...";
    progressSection.hidden = false;
    result.hidden = true;

    setProgress("Starting OCR engine...", 0);

    try {
      const response = await Tesseract.recognize(
        selectedFile,
        "eng",
        {
          logger: (message) => {
            if (message.status) {
              const status = message.status
                .replace(/_/g, " ")
                .replace(/\b\w/g, char => char.toUpperCase());

              const progress = (message.progress || 0) * 100;

              setProgress(status, progress);
            }
          }
        }
      );

      const text = response.data.text || "";

      extractedText.value = text.trim();

      result.hidden = false;

      if (text.trim()) {
        const wordCount = text.trim().split(/\s+/).length;
        resultInfo.textContent =
          `Successfully extracted approximately ${wordCount} words. You can edit the text before copying or downloading.`;

        setProgress("Text extraction complete!", 100);
      } else {
        resultInfo.textContent =
          "No readable text was detected. Try a clearer image with larger, sharper text.";

        setProgress("Processing complete. No text detected.", 100);
      }

    } catch (error) {
      console.error("OCR error:", error);

      alert(
        "Text extraction failed. Please check your internet connection and try again."
      );

      progressSection.hidden = true;

    } finally {
      isProcessing = false;
      extractButton.disabled = !selectedFile;
      extractButton.innerHTML = 'Extract Text <span>→</span>';
    }
  });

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

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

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

  window.addEventListener("beforeunload", clearPreview);
});
