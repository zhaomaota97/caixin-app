import React, { createContext, useContext, useState } from 'react';

export const THEMES = {
    light: {
        id: 'light', label: '标准',
        bg: '#f5f5f5', cardBg: '#fff', text: '#111', subText: '#555',
        mutedText: '#999', border: '#f0f0f0',
        brand: '#d32f2f', brandLight: '#fff0f0',
        headerBg: '#d32f2f', headerText: '#fff',
        searchBg: '#ebebeb', searchText: '#111', searchPlaceholder: '#aaa',
        sectionBg: '#f5f5f5',
    },
    dark: {
        id: 'dark', label: '深色',
        bg: '#111', cardBg: '#1c1c1e', text: '#f2f2f7', subText: '#aeaeb2',
        mutedText: '#636366', border: '#2c2c2e',
        brand: '#1c1c1e', brandLight: '#3a1512',
        headerBg: '#1c1c1e', headerText: '#f2f2f7',
        searchBg: '#2c2c2e', searchText: '#f2f2f7', searchPlaceholder: '#636366',
        sectionBg: '#111',
    },
    sepia: {
        id: 'sepia', label: '护眼',
        bg: '#f4efe6', cardBg: '#faf6ef', text: '#2c1a0e', subText: '#7a5c40',
        mutedText: '#a08060', border: '#e8ddc8',
        brand: '#8b4513', brandLight: '#f7ede0',
        headerBg: '#8b4513', headerText: '#fff',
        searchBg: '#ede3d0', searchText: '#2c1a0e', searchPlaceholder: '#a08060',
        sectionBg: '#f4efe6',
    },
    financeBlue: {
        id: 'financeBlue',
        label: '深蓝',
        bg: '#0A1121',
        cardBg: '#131E32',
        text: '#F0F4F8',
        subText: '#9BA9C4',
        mutedText: '#64748B',
        border: '#1E2D4A',
        brand: '#00D2FF',
        brandLight: 'rgba(0, 210, 255, 0.15)',
        headerBg: '#0D1829',
        headerText: '#F0F4F8',
        searchBg: '#131E32',
        searchText: '#F0F4F8',
        searchPlaceholder: '#64748B',
        sectionBg: '#0A1121',
    }

};

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
    const [themeId, setThemeId] = useState('light');
    return (
        <ThemeContext.Provider value={{ theme: THEMES[themeId], themeId, setThemeId, THEMES }}>
            {children}
        </ThemeContext.Provider>
    );
}

export const useTheme = () => useContext(ThemeContext);
