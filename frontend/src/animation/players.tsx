import { RuntimeLoader } from "@rive-app/canvas";
import riveWasm from "@rive-app/canvas/rive.wasm?url";
import lottieWasm from "@lottiefiles/dotlottie-web/dotlottie-player.wasm?url";
import { DotLottieReact, setWasmUrl } from "@lottiefiles/dotlottie-react";
import { useRive } from "@rive-app/react-canvas";
import { useReducedMotion } from "motion/react";
RuntimeLoader.setWasmUrl(riveWasm);
setWasmUrl(lottieWasm);
export function LottieAnimation({ src }: { src: string }) {
  const reduce = useReducedMotion();
  return (
    <DotLottieReact
      key={String(reduce)}
      src={src}
      autoplay={!reduce}
      loop={!reduce}
    />
  );
}
export function RiveAnimation({ src }: { src: string }) {
  const reduce = useReducedMotion();
  return <RivePlayer key={src + reduce} src={src} play={!reduce} />;
}
function RivePlayer({ src, play }: { src: string; play: boolean }) {
  const { RiveComponent } = useRive({ src, autoplay: play });
  return <RiveComponent />;
}
