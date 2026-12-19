import { useEffect, useRef } from "react";
import { Show } from "./pixel/show";
import pond from "./assets/pond.png";
import phuwin from "./assets/phuwin.png";
import martin from "./assets/martin.png";
import james from "./assets/james.png";
import juhoon from "./assets/juhoon.png";
import seonghyeon from "./assets/seonghyeon.png";
import keonho from "./assets/keonho.png";
import hoaPhotoHd from "./assets/hoa_photo_hd.png";

// Release order of the idol portrait balloons
const PORTRAITS = [pond, phuwin, martin, james, juhoon, seonghyeon, keonho];

const load = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let show: Show | null = null;
    let dead = false;
    const fontsReady = document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve();
    Promise.all([Promise.all([...PORTRAITS.map(load), load(hoaPhotoHd)]), fontsReady]).then(([imgs]) => {
      if (dead || !ref.current) return;
      const featuredCakeImg = imgs[imgs.length - 1];
      const balloonImgs = imgs.slice(0, PORTRAITS.length);
      show = new Show(ref.current, balloonImgs, featuredCakeImg);
      show.start();
    });
    return () => {
      dead = true;
      show?.stop();
    };
  }, []);

  return (
    <main className="fixed inset-0 h-full w-full overflow-hidden bg-[#110a2e]">
      <canvas
        ref={ref}
        data-testid="birthday-canvas"
        aria-label="Animated pixel-art birthday cake for Hoa with crisp portrait, idol balloons, and multilingual birthday wishes. Click or tap for confetti, hearts, and sound."
        className="fixed inset-0 block h-full w-full cursor-pointer touch-none select-none bg-[#110a2e]"
      />
    </main>
  );
}
