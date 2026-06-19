<h1 align="left">
  <img src="public/DC_icon.png" alt="DecorCraft Logo" width="30" /> DecoCraft – AI-Driven Interior Decor Generator
</h1>

**DecorCraft** is a web-based application that leverages Generative AI to help users visualize customized interior designs.

> **Project Abstract:** The AI-Driven Interior Decor project explores the use of artificial intelligence in interior design to create a customizable and intelligent design workflow. If a user inserts a normal room image, it provides modern, realistic images using an AI model trained on curated datasets to generate personalized interior design concepts based on user preferences, cultural contexts, and space requirements. The solution balances aesthetic appeal with functional needs, making it useful for interior designers, architects, and homeowners while showcasing the growing role of generative AI in creative industries.
>
> **Keywords:** *AI-driven interior design, ComfyUI, Low-Rank Adaptation (LoRA), customizable workflow, interior aesthetics*

---

## 🚀 Features

- Upload a room image and choose design preferences
- Generate AI-based interior designs in seconds
- View, compare, and download the output
- Responsive UI built with modern web technologies
- Hosted AI model on Replicate, image storage via ByteScale

---

## 🛠️ Tech Stack

| Layer        | Technologies Used                                          |
|--------------|------------------------------------------------------------|
| Frontend     | TypeScript, Next.js (App Router), Tailwind CSS             |
| AI Model     | Stable Diffusion, LoRA, ControlNet                         |
| Backend/API  | Hugging Face API (model inference), Next.js internal / Free APIs |
| Tools Used   | Auto1111, ComfyUI, KhoyaSS (for training and testing)      |
| Hosting      | Vercel (Frontend), Free APIs (Backend) |

---


## 📦 Installation & Setup

### 1. Clone the repository

```bash
git clone https://github.com/vishwaah/AI-Driven-Interior-Decor.git
cd AI-Driven-Interior-Decor
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env.local` file in the root directory and add:

```env
HF_API_KEY=your_hugging_face_api_key
GOOGLE_API_KEY=your_google_api_key
```

### 4. Run the development server

```bash
npm run dev
```

Visit `http://localhost:3000` to use the app locally.

---

## ⚙️ Model Deployment

- The fine-tuned Stable Diffusion model inference is handled via free tier APIs (e.g., Hugging Face, Google API).
- Image uploads are handled securely and processed directly without depending on paid third-party hosting.

---

## ✅ Functional Requirements

- Upload image and receive AI-generated output
- Choose room type and style
- Compare input and output
- Download final design image

## 🔐 Non-Functional Requirements

- Responsive and accessible UI
- Secure API key and data handling
- Average generation time: < 20 seconds
- Scalable for multi-user access

---

## 📃 License

This project is licensed under the [MIT License](LICENSE).

---

## 💡 Acknowledgements

- [Hugging Face](https://huggingface.co/)
- [Stable Diffusion by CompVis](https://github.com/CompVis/stable-diffusion)
- [ControlNet](https://github.com/lllyasviel/ControlNet)
- [ComfyUI](https://github.com/comfyanonymous/ComfyUI)
- [Auto1111 Web UI](https://github.com/AUTOMATIC1111/stable-diffusion-webui)

---

> 🌐 **DecorCraft** – Redefining interior design through AI ✨
