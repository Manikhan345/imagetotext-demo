# Image to Text Template

A free tool that reads the text in an image and lets you copy or download it. It is made with HTML, CSS and JavaScript.

**[Try the live demo](https://manikhan345.github.io/imagetotext-demo/)**

## How to use it
1. Choose a JPG, PNG, WEBP or BMP image.
2. Click **Extract Text**.
3. Copy the text or download it as a TXT file.

## What to know
- It reads English only.
- Your image is read in your browser.
- You need the internet, because the page loads Tesseract.js to read the text.
- Clear, sharp images give the best results.

## How to change the language
Open `script.js` and find `createWorker("eng"`. Change `eng` to another Tesseract language code, such as `fra` for French.

## Use this template
You are free to copy and change it for your own project.

Made by [SERP Mason](https://serpmason.com/). For more languages, use the full version at [Image to Text](https://imagetotext.studio/).
