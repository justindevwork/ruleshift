import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const VIRTUAL_THEME_ID = 'virtual:ruleshift-theme';
const RESOLVED_VIRTUAL_THEME_ID = '\0virtual:ruleshift-theme';

export default defineConfig(() => {
  const isCompanyEdition = process.env.VITE_EDITION === 'company';
  const companyScormPath = path.resolve(__dirname, 'src/styles/scorm.company.local.css');
  const companyScormCss =
    isCompanyEdition && fs.existsSync(companyScormPath)
      ? fs.readFileSync(companyScormPath, 'utf8').trim()
      : '';

  return {
    base: './',
    define: {
      __RULESHIFT_COMPANY_SCORM_CSS__: JSON.stringify(companyScormCss),
    },
    plugins: [
      react(),
      {
        name: 'ruleshift-edition-theme',
        resolveId(id: string): string | null {
          if (id === VIRTUAL_THEME_ID) return RESOLVED_VIRTUAL_THEME_ID;
          return null;
        },
        load(id: string): string | null {
          if (id !== RESOLVED_VIRTUAL_THEME_ID) {
            return null;
          }
          const companyThemePath = path.resolve(
            __dirname,
            'src/styles/theme.company.local.css',
          );
          if (isCompanyEdition && fs.existsSync(companyThemePath)) {
            const content = fs.readFileSync(companyThemePath, 'utf8').trim();
            if (content.length > 0) {
              return "import '/src/styles/theme.company.local.css';";
            }
          }
          return "import '/src/styles/theme.portfolio.css';";
        },
      },
    ],
  };
});
