import { FoldDirection } from "./FoldDirection";
import { LiveExhibit } from "./LiveExhibit";
import { RebelCut } from "./RebelCut";
import { ViewportMachine } from "./ViewportMachine";
import type { DirectionId } from "./directions";
import { LabSwitch } from "./primitives";
import "./showcase.css";

/** LAB ONLY — one direction at a time (only its own media is requested), plus the A/B/C/D switch. */
export function WebsiteShowcaseLab({ direction }: { direction: DirectionId }) {
  return (
    <div className="ws">
      <LabSwitch current={direction} />
      {direction === "a" && <FoldDirection />}
      {direction === "b" && <ViewportMachine />}
      {direction === "c" && <LiveExhibit />}
      {direction === "d" && <RebelCut />}
    </div>
  );
}
