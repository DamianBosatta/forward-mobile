// Visual review MD-27: the role in the menu header admits two lines instead of being cut.
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { DrawerHeader } from "../DrawerHeader";
import { radii, themeColors } from "@/libs/theme";
import { TEMAS, conTema, estilo } from "../__testing__/tema";

describe.each([true, false])("DrawerHeader (oscuro=%s)", (oscuro) => {
  it("lets the name and the role use two lines", () => {
    render(
      <DrawerHeader
        iniciales="AP"
        nombre="Ana Paz"
        rol="Administrador de sistemas · Gerencia"
        oscuro={oscuro}
      />,
    );
    expect(
      screen.getByText("Administrador de sistemas · Gerencia").props
        .numberOfLines,
    ).toBe(2);
    expect(screen.getByText("Ana Paz").props.numberOfLines).toBe(oscuro ? 3 : 2);
  });

  it("does not cut a long name at one line and keeps 'rol · depósito' under it (F720)", () => {
    render(
      <DrawerHeader
        iniciales="CC"
        nombre="Carlos Chofer Central del Depósito"
        rol="Chofer · Depósito Central"
        oscuro={oscuro}
      />,
    );
    expect(
      screen.getByText("Carlos Chofer Central del Depósito").props
        .numberOfLines,
    ).toBe(oscuro ? 3 : 2);
    expect(screen.getByText("Chofer · Depósito Central")).toBeTruthy();
  });

  it("shows a 42-character name in full on the tablet drawer and keeps the phone limit (F840)", () => {
    const nombre = "Ana Guadalupe Fernandez de Lopez Ruiz Paez";
    render(<DrawerHeader iniciales="MF" nombre={nombre} rol="Administrador · Depósito Central" oscuro={oscuro} />);
    expect(screen.getByText(nombre).props.numberOfLines).toBe(oscuro ? 3 : 2);
    expect(screen.getByText("Administrador · Depósito Central").props.numberOfLines).toBe(2);
  });
});

describe.each(TEMAS)("DrawerHeader, neutral look (%s)", (tema) => {
  it("keeps a round 44 avatar with a soft fill, no border, and initials in the text colour", () => {
    conTema(tema);
    const c = themeColors[tema];
    render(<DrawerHeader iniciales="AP" nombre="Ana Paz" />);
    const iniciales = screen.getByText("AP");
    let avatar = iniciales.parent;
    while (avatar && estilo(avatar).width === undefined) avatar = avatar.parent;
    expect(estilo(avatar!)).toMatchObject({ width: 44, height: 44, borderRadius: radii.pastilla, backgroundColor: c.surfaceAlt, borderWidth: 0 });
    expect(estilo(iniciales).color).toBe(c.text);
    conTema("light");
  });
});
