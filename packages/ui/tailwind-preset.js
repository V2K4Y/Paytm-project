/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        canvas: "#F3F6FB",
        ink: {
          950: "#07111F",
          900: "#122033",
          700: "#31445C",
          500: "#5C6E84",
          400: "#8AA0B6",
          200: "#D5E0EC",
          100: "#EEF3F8",
        },
        brand: {
          50: "#E7F7FD",
          100: "#C6ECFA",
          400: "#2EC2F5",
          500: "#00AEEF",
          600: "#0090C8",
          700: "#0673A0",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(7, 17, 31, 0.05), 0 16px 40px -24px rgba(7, 17, 31, 0.35)",
      },
    },
  },
};
