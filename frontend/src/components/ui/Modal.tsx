import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { EASE_OUT } from "./motion";

// Last place the user pressed: modals grow from the button that opened them.
let lastPointer = { x: 0, y: 0 };
if (typeof window !== "undefined") {
  lastPointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  window.addEventListener(
    "pointerdown",
    (event) => {
      lastPointer = { x: event.clientX, y: event.clientY };
    },
    { capture: true, passive: true }
  );
}

/** Dimmed backdrop + panel that scales in from the last pointer position. */
export const ModalBackdrop = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const origin = useRef(lastPointer);

  useLayoutEffect(() => {
    const node = panelRef.current;
    if (!node) return;
    // The rect is already scaled around its center: undo that to get the real box.
    const rect = node.getBoundingClientRect();
    const left = rect.left + rect.width / 2 - node.offsetWidth / 2;
    const top = rect.top + rect.height / 2 - node.offsetHeight / 2;
    node.style.transformOrigin = `${origin.current.x - left}px ${origin.current.y - top}px`;
  }, []);

  // Portaled to <body>: an animated ancestor would otherwise trap position: fixed.
  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      onClick={onClose}
    >
      <motion.div
        ref={panelRef}
        className="flex max-h-full w-full justify-center"
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.38, ease: EASE_OUT }}
      >
        {children}
      </motion.div>
    </motion.div>,
    document.body
  );
};
