module.exports = {
  darkMode: 'class', // ✅ CRITICAL: Enable dark mode via class
  safelist: [
    "font-bold",
    "text-black",
    "text-white",
    "dark:text-white",
    "dark:text-black",
    "bg-white",
    "bg-yellow-100",
    "dark:bg-yellow-700",
    "dark:bg-gray-800",
    "dark:bg-gray-900",
    "text-yellow-800",
    "dark:text-yellow-100",
    "text-gray-600",
    "text-gray-500",
    "text-red-600"
  ],
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      keyframes: {
        flash: {
          '0%, 100%': { backgroundColor: '#f87171', color: 'white' },
          '50%': { backgroundColor: 'white', color: '#b91c1c' },
        },
      },
      animation: {
        flash: 'flash 1s infinite',
      },
    },
  },
  plugins: [],
};
