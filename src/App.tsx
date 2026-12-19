import { useEffect, useRef } from "react";
import { Show } from "./pixel/show";
import pond from "./assets/pond.png";
import phuwin from "./assets/phuwin.png";
import martin from "./assets/martin.png";
import james from "./assets/james.png";
import juhoon from "./assets/juhoon.png";
import seonghyeon from "./assets/seonghyeon.png";
import keonho from "./assets/keonho.png";

// release order of the portrait balloons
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
    Promise.all(PORTRAITS.map(load)).then((imgs) => {
      if (dead || !ref.current) return;
      show = new Show(ref.current, imgs);
      show.start();
    });
    return () => {
      dead = true;
      show?.stop();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="fixed inset-0 block h-full w-full cursor-pointer touch-none select-none bg-[#110a2e]"
      style={{ imageRendering: "pixelated" }}
    />
  );
}
