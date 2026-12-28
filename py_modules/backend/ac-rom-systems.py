"""Launch profiles for ROMs supported by AC's bundled RetroAchievements reader."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class System:
  console: int
  label: str
  folders: str
  # Each pair is a preference-ordered group of RetroArch cores and supported media.
  cores: tuple[tuple[str, str], ...]
  standalone: tuple[str, str] | None = None
  unzip: bool = True
  # For less common systems require a core info file naming the actual system.
  database_formats: str = ""


# EmuDeck launcher basename -> (display name, options, Flatpak, AppImage prefix).
LAUNCHERS = {
  "dolphin-emu": ("Dolphin", "-b -e", "org.DolphinEmu.dolphin-emu", ""),
  "pcsx2-qt": ("PCSX2", "-batch -fullscreen -nogui", "net.pcsx2.PCSX2", "pcsx2"),
  "duckstation": ("DuckStation", "-batch -fullscreen", "", "duckstation"),
  "ppsspp": ("PPSSPP", "", "org.ppsspp.PPSSPP", ""),
  "melonds": ("melonDS", "", "net.kuribo64.melonDS", ""),
  "azahar": ("Azahar", "", "", "azahar"),
}
_SNES = "smc sfc swc fig"
_LEGACY = _SNES + " gd3 gd7 dx2 bsx"
_GB = "gambatte sameboy gearboy mgba vbam"
_GEN = "genesis_plus_gx genesis_plus_gx_wide"
_SMS = "gearsystem " + _GEN + " picodrive"
_DS = "melondsds melonds"
_GC = "iso rvz wia gcz ciso"
_PS = "cue chd bin img iso pbp m3u"
_PS2 = "iso chd cso zso cue bin img"
_PSP = "iso cso pbp chd"
SYSTEMS = {
  "genesis": System(1, "Genesis/Mega Drive", "megadrive megadrivejp genesiswide md",
                    ((_GEN + " picodrive blastem", "md mdx smd gen bin 68k sgd"),)),
  "n64": System(2, "Nintendo 64", "n64dd nintendo64", (("mupen64plus_next parallel_n64", "n64 v64 z64 ndd bin u1"),)),
  "snes": System(3, "SNES/Super Famicom", "sfc satellaview sufami", (
    ("snes9x", _SNES + " bs st"), ("bsnes mesen-s bsnes_hd_beta", _SNES + " bs"),
    ("snes9x2010 snes9x2005_plus snes9x2005 snes9x2002", _LEGACY), ("chimerasnes", _LEGACY + " bs st"))),
  "gb": System(4, "Game Boy", "gameboy sgb", ((_GB, "gb dmg sgb"),)),
  "gba": System(5, "Game Boy Advance", "gameboyadvance", (
    ("mgba vbam", "gba"), ("mednafen_gba", "gba agb bin"), ("tempgba", "gba agb bin gbz"))),
  "gbc": System(6, "Game Boy Color", "gameboycolor", ((_GB, "gbc cgb"),)),
  "nes": System(7, "NES/Famicom", "famicom", (("fceumm nestopia mesen", "nes fds unf unif"), ("quicknes", "nes"))),
  "pce": System(8, "PC Engine/TurboGrafx-16", "pcengine tg16 turbografx16 supergrafx",
                (("mednafen_pce mednafen_pce_fast", "pce sgx"), ("mednafen_supergrafx", "sgx pce"))),
  "segacd": System(9, "Sega CD", "megacd megacdjp", ((_GEN + " picodrive", "cue iso chd m3u"),), unzip=False),
  "sega32x": System(10, "32X", "32x sega32xjp", (("picodrive", "32x bin"),)),
  "mastersystem": System(11, "Master System", "sms markiii", ((_SMS, "sms"),)),
  "psx": System(12, "PlayStation", "ps1 playstation", (("swanstation mednafen_psx_hw mednafen_psx pcsx_rearmed", _PS),),
                ("duckstation", _PS), False),
  "lynx": System(13, "Atari Lynx", "atarilynx", (("handy mednafen_lynx", "lnx lyx"),)),
  "ngp": System(14, "Neo Geo Pocket", "ngpc", (("mednafen_ngp", "ngp ngc ngpc npc"),)),
  "gamegear": System(15, "Game Gear", "gg", ((_SMS, "gg"),)),
  "gc": System(16, "GameCube", "gamecube ngc", (("dolphin", _GC + " gcm"),), ("dolphin-emu", _GC + " gcm"), False),
  "jaguar": System(17, "Atari Jaguar", "atarijaguar", (("virtualjaguar", "j64 jag rom abs cof bin prg"),)),
  "nds": System(18, "Nintendo DS", "ds nintendods", ((_DS + " desmume desmume2015", "nds ids"),), ("melonds", "nds")),
  "wii": System(19, "Wii", "nintendowii", (("dolphin", _GC + " wbfs wad"),), ("dolphin-emu", _GC + " wbfs wad"), False),
  "ps2": System(21, "PlayStation 2", "playstation2", (("pcsx2", _PS2),), ("pcsx2-qt", _PS2), False),
  "odyssey2": System(23, "Magnavox Odyssey 2", "videopac", (("o2em", "bin"),)),
  "pokemini": System(24, "Pokemon Mini", "pokemonmini", (("pokemini", "min"),)),
  "atari2600": System(25, "Atari 2600", "a2600", (("stella stella2014", "a26 bin"),)),
  "dos": System(26, "DOS", "pc dosbox msdos", (("dosbox_pure", "zip dosz"),), unzip=False),
  "arcade": System(27, "Arcade", "fbneo fba mame mame2003plus neogeo cps1 cps2 cps3",
                   (("fbneo mame fbalpha2012 mame2003_plus", "zip 7z"),), unzip=False),
  "virtualboy": System(28, "Virtual Boy", "vb", (("mednafen_vb", "vb vboy bin"),)),
  "msx": System(29, "MSX", "msx1 msx2 msx2plus msxturbor", (("bluemsx fmsx", "rom ri mx1 mx2 dsk cas"),)),
  "c64": System(30, "Commodore 64", "commodore64", (("vice_x64sc vice_x64", "d64 d71 d81 g64 x64 t64 tap prg p00 crt bin"),)),
  "oric": System(32, "Oric", "oric1 atmos", (), database_formats="tap dsk"),
  "sg1000": System(33, "SG-1000", "sg-1000", ((_SMS, "sg"),)),
  "amstradcpc": System(37, "Amstrad CPC", "cpc", (("cap32", "dsk sna tap cdt voc cpr"),)),
  "apple2": System(38, "Apple II", "appleii", (), database_formats="dsk do po woz nib"),
  "saturn": System(39, "Saturn", "saturnjp segasaturn", (("mednafen_saturn kronos yabause", "chd cue m3u iso"),), unzip=False),
  "dreamcast": System(40, "Dreamcast", "dc", (("flycast", "chd cdi cue gdi m3u"),), unzip=False),
  "psp": System(41, "PlayStation Portable", "playstationportable", (("ppsspp", _PSP),), ("ppsspp", _PSP), False),
  "3do": System(43, "3DO Interactive Multiplayer", "3dojp", (("opera", "iso bin chd cue"),), unzip=False),
  "colecovision": System(44, "ColecoVision", "coleco", (("bluemsx", "col rom"),)),
  "intellivision": System(45, "Intellivision", "intv", (("freeintv", "int bin rom"),)),
  "vectrex": System(46, "Vectrex", "vec", (("vecx", "bin vec"),)),
  "pc88": System(47, "PC-8000/8800", "pc8000 pc8800", (("quasi88", "d88 u88"),)),
  "pcfx": System(49, "PC-FX", "pc-fx", (("mednafen_pcfx", "cue chd"),), unzip=False),
  "atari7800": System(51, "Atari 7800", "a7800", (("prosystem", "a78 bin"),)),
  "wonderswan": System(53, "WonderSwan", "wonderswancolor ws wsc", (("mednafen_wswan", "ws wsc pc2 pcv2"),)),
  "scv": System(55, "Super Cassette Vision", "supercassettevision", (("emuscv", "cart bin rom"),)),
  "neogeocd": System(56, "Neo Geo CD", "neocd ngcd", (("neocd", "cue chd"),), unzip=False),
  "channelf": System(57, "Fairchild Channel F", "fairchild", (("freechaf", "bin chf"),)),
  "zxspectrum": System(59, "ZX Spectrum", "spectrum", (("fuse", "tzx tap z80 rzx scl trd dsk dck sna szx"),)),
  "3ds": System(62, "Nintendo 3DS", "n3ds", (("citra citra_canary", "3ds 3dsx cci cxi"),), ("azahar", "cci cxi 3dsx"), False),
  "supervision": System(63, "Watara Supervision", "watara", (("potator", "bin sv"),)),
  "tic80": System(65, "TIC-80", "tic-80", (("tic80", "tic"),)),
  "megaduck": System(69, "Mega Duck", "mega_duck", (("sameduck", "bin duck"),)),
  "arduboy": System(71, "Arduboy", "", (("arduous", "hex"),)),
  "wasm4": System(72, "WASM-4", "wasm-4", (("wasm4", "wasm"),)),
  "arcadia": System(73, "Arcadia 2001", "arcadia2001", (), database_formats="bin rom"),
  "vc4000": System(74, "Interton VC 4000", "interton", (), database_formats="bin rom"),
  "elektor": System(75, "Elektor TV Games Computer", "tvc", (), database_formats="bin rom"),
  "jaguarcd": System(77, "Atari Jaguar CD", "atarijaguarcd", (), unzip=False, database_formats="cue chd"),
  "ti83": System(79, "TI-83", "ti-83", (), database_formats="83p 8xp"),
  "pcecd": System(76, "PC Engine CD/TurboGrafx-CD", "pcenginecd tg-cd tgcd", (("mednafen_pce mednafen_pce_fast", "cue chd m3u"),), unzip=False),
  "dsi": System(78, "Nintendo DSi", "ndsi", ((_DS, "dsi nds"),), ("melonds", "dsi nds")),
  "uzebox": System(80, "Uzebox", "", (("uzem", "uze"),)),
  "fds": System(81, "Famicom Disk System", "famicomdisksystem", (("fceumm nestopia mesen", "fds"),)),
}

def supports(system: System, formats: set[str]) -> bool:
  return formats.issubset(system.database_formats.split()) or any(
    formats.issubset(extensions.split()) for _, extensions in system.cores
  )


EXTENSIONS = {ext for system in SYSTEMS.values() for _, formats in system.cores for ext in formats.split()}
EXTENSIONS.update(ext for system in SYSTEMS.values() for ext in system.database_formats.split())
