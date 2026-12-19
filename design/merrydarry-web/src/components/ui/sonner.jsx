import { Toaster as Sonner } from "sonner";

function Toaster(props) {
  return (
    <Sonner
      position="bottom-center"
      offset={88}
      toastOptions={{
        style: {
          background: "var(--navy)",
          color: "#fff",
          border: "none",
          borderRadius: "16px",
          fontFamily: "var(--font-sans)",
          fontSize: "14px",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
