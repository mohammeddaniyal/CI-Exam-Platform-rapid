import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: {
            DEFAULT: '#05192F',
            dark: '#031020',
            light: '#0A2544',
            surface: '#0B1E36',
          },
          orange: {
            DEFAULT: '#FF5800',
            hover: '#E04D00',
            light: '#FFF3EC',
            dark: '#CC4600',
          },
          steel: {
            DEFAULT: '#005075',
            hover: '#003D59',
            light: '#E6F0F5',
            dark: '#002C40',
          },
        },
        primary: {
          DEFAULT: '#FF5800', // Code Impact Orange
          hover: '#E04D00',
          light: '#FFF3EC',
          dark: '#CC4600',
        },
        navy: {
          DEFAULT: '#05192F', // Code Impact Midnight Navy
          hover: '#0A2544',
          light: '#0E3159',
        },
        steel: {
          DEFAULT: '#005075',
          hover: '#003D59',
          light: '#E6F0F5',
        },
        surface: '#FFFFFF',
        background: '#F8FAFC',
        border: '#E2E8F0',
        'text-primary': '#0F172A',
        'text-secondary': '#334155',
        'text-muted': '#64748B',
        success: {
          DEFAULT: '#10B981',
          light: '#ECFDF5',
          dark: '#059669',
        },
        warning: {
          DEFAULT: '#F59E0B',
          light: '#FFFBEB',
          dark: '#D97706',
        },
        error: {
          DEFAULT: '#EF4444',
          light: '#FEF2F2',
          dark: '#DC2626',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '8px',
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(5, 25, 47, 0.05)',
        sm: '0 1px 3px 0 rgba(5, 25, 47, 0.08), 0 1px 2px -1px rgba(5, 25, 47, 0.08)',
        md: '0 4px 6px -1px rgba(5, 25, 47, 0.08), 0 2px 4px -2px rgba(5, 25, 47, 0.06)',
        lg: '0 10px 15px -3px rgba(5, 25, 47, 0.08), 0 4px 6px -4px rgba(5, 25, 47, 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
