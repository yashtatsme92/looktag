/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  testMatch: ["**/src/**/*.test.ts"],
  moduleNameMapper: {
    "^@looktag/shared$": "<rootDir>/../../packages/shared/src/index.ts",
    "^@looktag/shared/(.*)$": "<rootDir>/../../packages/shared/src/$1",
    "^(\\.{1,2}/.*)\\.ts$": "$1",
    "^@babel/runtime/(.*)$": "<rootDir>/node_modules/@babel/runtime/$1",
  },
};
