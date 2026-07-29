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
      // Registered here rather than only on `body`, because App.jsx puts a
      // `font-sans` utility on the root element which would otherwise win
      // over the base rule and silently fall back to the system stack.
      fontFamily: {
        sans: ['Sora', 'system-ui', 'sans-serif'],
        data: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        flash: {
          '0%, 100%': { backgroundColor: '#f87171', color: 'white' },
          '50%': { backgroundColor: 'white', color: '#b91c1c' },
        },
        gradient: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        blob: {
          '0%': { transform: 'translate(0px, 0px) scale(1)' },
          '33%': { transform: 'translate(30px, -50px) scale(1.1)' },
          '66%': { transform: 'translate(-20px, 20px) scale(0.9)' },
          '100%': { transform: 'translate(0px, 0px) scale(1)' },
        }
      },
      animation: {
        flash: 'flash 1s infinite',
        'gradient-slow': 'gradient 15s ease infinite',
        'blob': 'blob 7s infinite',
      },
    },
  },
  plugins: [],
};
