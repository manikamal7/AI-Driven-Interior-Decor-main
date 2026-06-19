"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useState, useRef, useCallback } from "react";
import { CompareSlider } from "../../components/CompareSlider";
import Footer from "../../components/Footer";
import Header from "../../components/Header";
import LoadingDots from "../../components/LoadingDots";
import ResizablePanel from "../../components/ResizablePanel";
import Toggle from "../../components/Toggle";
import appendNewToName from "../../utils/appendNewToName";
import downloadPhoto from "../../utils/downloadPhoto";
import DropDown from "../../components/DropDown";
import { roomType, rooms, themeType, themes } from "../../utils/dropdownTypes";

export default function DreamPage() {
  const [originalPhoto, setOriginalPhoto] = useState<string | null>(null);
  // Store the actual File object so we can regenerate without re-uploading
  const [uploadedFile, setUploadedFile]   = useState<File | null>(null);
  const [restoredImage, setRestoredImage] = useState<string | null>(null);
  const [loading, setLoading]             = useState<boolean>(false);
  const [restoredLoaded, setRestoredLoaded] = useState<boolean>(false);
  const [sideBySide, setSideBySide]       = useState<boolean>(false);
  const [error, setError]                 = useState<string | null>(null);
  const [photoName, setPhotoName]         = useState<string | null>(null);
  const [theme, setTheme]                 = useState<themeType>("Modern");
  const [room, setRoom]                   = useState<roomType>("Living Room");

  // Ref to the hidden file input — lets us clear its value so the same
  // file can be re-selected after clicking "Generate New Room".
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── File selection handler ───────────────────────────────────────────────
  // Only stores the file + preview. Does NOT auto-generate.
  // Generation is triggered explicitly by the "Generate Room" button.
  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        setPhotoName(file.name);
        setUploadedFile(file);
        setRestoredImage(null);
        setRestoredLoaded(false);
        setError(null);

        const reader = new FileReader();
        reader.onload = (event) => {
          setOriginalPhoto(event.target?.result as string);
        };
        reader.readAsDataURL(file);
      }
    },
    []
  );

  // ── Core generation function ─────────────────────────────────────────────
  // Reads theme + room directly from React state at call time —
  // no stale-closure risk because this is called from a button click handler
  // or useCallback that always has the latest state via closure capture
  // of the setter result at render time.
  async function generatePhoto(file: File, currentTheme: themeType, currentRoom: roomType) {
    setLoading(true);
    setError(null);
    setRestoredImage(null);
    setRestoredLoaded(false);

    console.log(`[generatePhoto] theme=${currentTheme}, room=${currentRoom}, file=${file.name}`);

    const formData = new FormData();
    formData.append("image", file);
    formData.append("theme", currentTheme);
    formData.append("room", currentRoom);

    try {
      const res = await fetch("/generate", {
        method: "POST",
        body: formData,
      });

      const text = await res.text();
      let newPhoto: any;
      try {
        newPhoto = JSON.parse(text);
      } catch {
        newPhoto = text;
      }

      if (res.status !== 200) {
        setError(
          newPhoto?.error ||
            newPhoto?.message ||
            (typeof newPhoto === "string" ? newPhoto : "Failed to generate image.")
        );
      } else {
        setRestoredImage(Array.isArray(newPhoto) ? newPhoto[1] : newPhoto);
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setTimeout(() => setLoading(false), 1300);
    }
  }

  // ── "Generate Room" button handler ──────────────────────────────────────
  // Passes current theme + room by value — zero stale-closure risk.
  const handleGenerate = () => {
    if (!uploadedFile) return;
    generatePhoto(uploadedFile, theme, room);
  };

  // ── "Start Over" handler ────────────────────────────────────────────────
  const handleReset = () => {
    setOriginalPhoto(null);
    setUploadedFile(null);
    setRestoredImage(null);
    setRestoredLoaded(false);
    setError(null);
    // Clear the file input value so the same file can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="flex max-w-6xl mx-auto flex-col items-center justify-center py-2 min-h-screen">
      <Header />
      <main className="flex flex-1 w-full flex-col items-center justify-center text-center px-4 mt-4 sm:mb-0 mb-8">
        <h1 className="mx-auto max-w-4xl font-display text-4xl font-bold tracking-normal text-slate-100 sm:text-6xl mb-5">
          Generate your <span className="text-purple-500">dream</span> room
        </h1>
        <ResizablePanel>
          <AnimatePresence mode="wait">
            <motion.div className="flex justify-between items-center w-full flex-col mt-4">

              {/* ── Step selectors — always visible until result is shown ── */}
              {!restoredImage && (
                <>
                  {/* Step 1 – Theme */}
                  <div className="space-y-4 w-full max-w-sm">
                    <div className="flex mt-3 items-center space-x-3">
                      <Image src="/number-1-white.svg" width={30} height={30} alt="1 icon" />
                      <p className="text-left font-medium">Choose your room theme.</p>
                    </div>
                    <DropDown
                      theme={theme}
                      setTheme={(newTheme) => setTheme(newTheme as themeType)}
                      themes={themes}
                    />
                  </div>

                  {/* Step 2 – Room type */}
                  <div className="space-y-4 w-full max-w-sm">
                    <div className="flex mt-10 items-center space-x-3">
                      <Image src="/number-2-white.svg" width={30} height={30} alt="2 icon" />
                      <p className="text-left font-medium">Choose your room type.</p>
                    </div>
                    <DropDown
                      theme={room}
                      setTheme={(newRoom) => setRoom(newRoom as roomType)}
                      themes={rooms}
                    />
                  </div>

                  {/* Step 3 – Upload */}
                  <div className="mt-4 w-full max-w-sm">
                    <div className="flex mt-6 w-96 items-center space-x-3">
                      <Image src="/number-3-white.svg" width={30} height={30} alt="3 icon" />
                      <p className="text-left font-medium">Upload a picture of your room.</p>
                    </div>
                  </div>

                  {/* Drop zone */}
                  {!originalPhoto && (
                    <div className="flex items-center justify-center w-full max-w-2xl mt-4">
                      <label
                        htmlFor="dropzone-file"
                        className="flex flex-col items-center justify-center w-full h-64 border-2 border-slate-600 border-dashed rounded-lg cursor-pointer bg-slate-800 hover:bg-slate-700 transition"
                      >
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <svg className="w-10 h-10 mb-4 text-slate-400" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 20 16">
                            <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 13h3a3 3 0 0 0 0-6h-.025A5.56 5.56 0 0 0 16 6.5 5.5 5.5 0 0 0 5.207 5.021C5.137 5.017 5.071 5 5 5a4 4 0 0 0 0 8h2.167M10 15V6m0 0L8 8m2-2 2 2"/>
                          </svg>
                          <p className="mb-2 text-sm text-slate-300">
                            <span className="font-semibold">Click to upload</span> or drag and drop
                          </p>
                          <p className="text-xs text-slate-400">SVG, PNG, JPG or GIF</p>
                        </div>
                        <input
                          id="dropzone-file"
                          ref={fileInputRef}
                          type="file"
                          className="hidden"
                          accept="image/*"
                          onChange={handleFileChange}
                        />
                      </label>
                    </div>
                  )}

                  {/* Preview + Generate button (shown after file is picked) */}
                  {originalPhoto && !restoredImage && (
                    <div className="flex flex-col items-center mt-4 gap-4 w-full">
                      <Image
                        alt="original photo"
                        src={originalPhoto}
                        className="rounded-2xl h-96"
                        width={475}
                        height={475}
                      />
                      {/* Action row */}
                      <div className="flex gap-3 flex-wrap justify-center">
                        {/* Change image */}
                        <label
                          htmlFor="dropzone-file"
                          className="cursor-pointer border border-slate-500 text-slate-300 rounded-full font-medium px-4 py-2 hover:bg-slate-700 transition text-sm"
                        >
                          Change Image
                        </label>

                        {/* Generate — explicitly reads current theme/room */}
                        {!loading && (
                          <button
                            id="generate-btn"
                            onClick={handleGenerate}
                            className="bg-purple-500 rounded-full text-white font-medium px-6 py-2 hover:bg-purple-600 transition"
                          >
                            ✨ Generate {theme} {room}
                          </button>
                        )}

                        {loading && (
                          <button disabled className="bg-purple-400 rounded-full text-white font-medium px-6 pt-2 pb-3">
                            <span className="pt-4"><LoadingDots color="white" style="large" /></span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ── Result view ─────────────────────────────────────────── */}
              {restoredImage && (
                <div>
                  Here&apos;s your remodeled <b>{room.toLowerCase()}</b> in the{" "}
                  <b>{theme.toLowerCase()}</b> theme!{" "}
                </div>
              )}

              <div className={`${restoredLoaded ? "visible mt-6 -ml-8" : "invisible"}`}>
                <Toggle
                  className={`${restoredLoaded ? "visible mb-6" : "invisible"}`}
                  sideBySide={sideBySide}
                  setSideBySide={(newVal) => setSideBySide(newVal)}
                />
              </div>

              {restoredLoaded && sideBySide && (
                <CompareSlider original={originalPhoto!} restored={restoredImage!} />
              )}

              {restoredImage && originalPhoto && !sideBySide && (
                <div className="flex sm:space-x-4 sm:flex-row flex-col">
                  <div>
                    <h2 className="mb-1 font-medium text-lg">Original Room</h2>
                    <Image
                      alt="original photo"
                      src={originalPhoto}
                      className="rounded-2xl relative w-full h-96"
                      width={475}
                      height={475}
                    />
                  </div>
                  <div className="sm:mt-0 mt-8">
                    <h2 className="mb-1 font-medium text-lg">Generated Room</h2>
                    <a href={restoredImage} target="_blank" rel="noreferrer">
                      <Image
                        alt="restored photo"
                        src={restoredImage}
                        className="rounded-2xl relative sm:mt-0 mt-2 cursor-zoom-in w-full h-96"
                        width={475}
                        height={475}
                        onLoadingComplete={() => setRestoredLoaded(true)}
                      />
                    </a>
                  </div>
                </div>
              )}

              {/* Error banner */}
              {error && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-xl mt-8" role="alert">
                  <span className="block sm:inline">{error}</span>
                </div>
              )}

              {/* Bottom action buttons */}
              <div className="flex space-x-2 justify-center flex-wrap gap-2">
                {/* Try different theme — regenerates without re-uploading */}
                {restoredImage && uploadedFile && !loading && (
                  <button
                    onClick={handleGenerate}
                    className="bg-purple-500 rounded-full text-white font-medium px-4 py-2 mt-8 hover:bg-purple-600 transition"
                  >
                    ✨ Regenerate with {theme}
                  </button>
                )}

                {/* Start over */}
                {originalPhoto && !loading && (
                  <button
                    onClick={handleReset}
                    className="bg-slate-600 rounded-full text-white font-medium px-4 py-2 mt-8 hover:bg-slate-500 transition"
                  >
                    Start Over
                  </button>
                )}

                {restoredLoaded && (
                  <button
                    onClick={() => downloadPhoto(restoredImage!, appendNewToName(photoName!))}
                    className="bg-white rounded-full text-black border font-medium px-4 py-2 mt-8 hover:bg-gray-100 transition"
                  >
                    Download Generated Room
                  </button>
                )}
              </div>

            </motion.div>
          </AnimatePresence>
        </ResizablePanel>
      </main>
      <Footer />
    </div>
  );
}
