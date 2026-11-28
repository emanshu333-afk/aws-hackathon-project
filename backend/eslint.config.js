import js from '@eslint/js';
import globals from 'globals';
export default [{ignores:['node_modules/**','coverage/**','prisma.config.ts']},js.configs.recommended,{files:['**/*.js'],languageOptions:{globals:globals.node},rules:{'no-unused-vars':['error',{argsIgnorePattern:'^_'}]}},{files:['public/**/*.js'],languageOptions:{globals:globals.browser}}];
