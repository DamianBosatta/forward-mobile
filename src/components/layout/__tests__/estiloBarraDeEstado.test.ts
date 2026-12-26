// Visual review MB-19: the status bar icons follow what is painted under them.
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock("expo-local-authentication", () => ({}));
jest.setTimeout(60_000);

const cargar = () =>
  require("../../../../app/_layout").estiloDeBarraDeEstado as (
    isDark: boolean,
  ) => string;

// The tablet menu is light in the light theme too (direction C), so the icons follow the theme on every device.
describe("estiloDeBarraDeEstado", () => {
  it("light theme: dark icons over light surfaces", () => {
    expect(cargar()(false)).toBe("dark");
  });
  it("dark theme: light icons", () => {
    expect(cargar()(true)).toBe("light");
  });
  it("only the theme decides: the screen width is not an input", () => {
    expect(cargar().length).toBe(1);
  });
});
