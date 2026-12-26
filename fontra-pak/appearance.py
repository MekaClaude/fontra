"""The look of our own window. It follows the theme, the accent color, the corners and
the interface size that the user chose in Fontra: the pages tell us about those, see
theme-settings.js."""

import json
import re
import sys
from dataclasses import dataclass, field

from PyQt6.QtCore import QSettings, Qt
from PyQt6.QtGui import QColor, QGuiApplication, QPalette

APPEARANCE_KEY = "appearance"

# For the first launch, before any page told us. These are the colors of the "light"
# and "dark" themes.
DEFAULT_COLORS = {
    False: {
        "surface": "#ffffff",
        "bar": "#eeeeee",
        "background": "#f6f6f6",
        "foreground": "#000000",
        "muted": "#525252",
        "field": "#ededed",
        "popup": "#f5f5f5",
        "border": "#dbdbdb",
        "strongBorder": "#b8b8b8",
        "accent": "#d0104c",
        "accentForeground": "#ffffff",
    },
    True: {
        "surface": "#484848",
        "bar": "#3c3c3c",
        "background": "#333333",
        "foreground": "#ffffff",
        "muted": "#c5c5c5",
        "field": "#555555",
        "popup": "#4f4f4f",
        "border": "#626262",
        "strongBorder": "#808080",
        "accent": "#ff5c85",
        "accentForeground": "#2b0610",
    },
}

CORNER_RADIUS = {"square": 2, "soft": 6, "round": 10}
MIN_SIZE, MAX_SIZE = 70, 160


@dataclass(frozen=True)
class Appearance:
    isDark: bool = False
    followsSystem: bool = True
    corners: str = "soft"
    interfaceSize: int = 100
    colors: dict = field(default_factory=lambda: DEFAULT_COLORS[False])

    @property
    def scale(self) -> float:
        return self.interfaceSize / 100

    def px(self, value: float) -> int:
        """A length that depends on the interface size"""
        return max(1, round(value * self.scale))

    def color(self, name: str) -> QColor:
        return QColor(self.colors[name])

    @classmethod
    def default(cls) -> "Appearance":
        isDark = QGuiApplication.styleHints().colorScheme() == Qt.ColorScheme.Dark
        return cls(isDark=isDark, colors=DEFAULT_COLORS[isDark])

    @classmethod
    def fromDict(cls, data) -> "Appearance | None":
        """Anything can be in `data`: ignore what doesn't make sense"""
        if not isinstance(data, dict) or not isinstance(data.get("colors"), dict):
            return None
        isDark = data.get("isDark") is True
        colors = {
            name: (
                color
                if isinstance(color := data["colors"].get(name), str)
                and re.fullmatch(r"#[0-9a-f]{6}", color)
                else default
            )
            for name, default in DEFAULT_COLORS[isDark].items()
        }
        corners = data.get("corners")
        size = data.get("interfaceSize")
        return cls(
            isDark=isDark,
            followsSystem=data.get("followsSystem") is not False,
            corners=(
                corners
                if isinstance(corners, str) and corners in CORNER_RADIUS
                else "soft"
            ),
            interfaceSize=(
                max(MIN_SIZE, min(MAX_SIZE, round(size)))
                if isinstance(size, (int, float)) and not isinstance(size, bool)
                else 100
            ),
            colors=colors,
        )

    def toDict(self) -> dict:
        return {
            "isDark": self.isDark,
            "followsSystem": self.followsSystem,
            "corners": self.corners,
            "interfaceSize": self.interfaceSize,
            "colors": self.colors,
        }


def _settingsKey(isDarkSystem: bool) -> str:
    # The theme can depend on the color scheme of the system
    return f"{APPEARANCE_KEY}-{'dark' if isDarkSystem else 'light'}"


def _isDarkSystem() -> bool:
    return QGuiApplication.styleHints().colorScheme() == Qt.ColorScheme.Dark


def _load(settings: QSettings, isDarkSystem: bool) -> Appearance | None:
    try:
        data = json.loads(settings.value(_settingsKey(isDarkSystem), ""))
    except (TypeError, ValueError):
        return None
    return Appearance.fromDict(data)


def loadAppearance(settings: QSettings) -> Appearance:
    return _load(settings, _isDarkSystem()) or Appearance.default()


def saveAppearance(settings: QSettings, appearance: Appearance) -> None:
    isDarkSystem = _isDarkSystem()
    value = json.dumps(appearance.toDict())
    settings.setValue(_settingsKey(isDarkSystem), value)
    if not appearance.followsSystem:
        settings.setValue(_settingsKey(not isDarkSystem), value)
    else:
        # A fixed theme that the user chose earlier no longer counts
        other = _load(settings, not isDarkSystem)
        if other is not None and not other.followsSystem:
            settings.remove(_settingsKey(not isDarkSystem))


def styleNativeTitleBar(window, appearance: Appearance) -> None:
    """For windows that keep the title bar of Windows: give it our colors"""
    if sys.platform != "win32" or QGuiApplication.platformName() != "windows":
        return
    import ctypes

    def colorRef(name):
        color = appearance.color(name)
        return color.red() | color.green() << 8 | color.blue() << 16

    # Dark mode, caption color (Windows 11), text color (Windows 11)
    for attribute, value in [
        (20, int(appearance.isDark)),
        (35, colorRef("bar")),
        (36, colorRef("foreground")),
    ]:
        ctypes.windll.dwmapi.DwmSetWindowAttribute(
            ctypes.c_void_p(int(window.winId())),
            attribute,
            ctypes.byref(ctypes.c_int(value)),
            4,
        )


def makePalette(appearance: Appearance) -> QPalette:
    palette = QPalette()
    roles = QPalette.ColorRole
    for role, name in [
        (roles.Window, "surface"),
        (roles.WindowText, "foreground"),
        (roles.Base, "field"),
        (roles.AlternateBase, "surface"),
        (roles.Text, "foreground"),
        (roles.PlaceholderText, "muted"),
        (roles.Button, "field"),
        (roles.ButtonText, "foreground"),
        (roles.ToolTipBase, "popup"),
        (roles.ToolTipText, "foreground"),
        (roles.Highlight, "accent"),
        (roles.HighlightedText, "accentForeground"),
        (roles.Accent, "accent"),
        (roles.Link, "accent"),
        (roles.Mid, "border"),
        (roles.Dark, "strongBorder"),
    ]:
        palette.setColor(role, appearance.color(name))
    disabled = appearance.color("foreground")
    disabled.setAlphaF(0.4)
    for role in [roles.WindowText, roles.Text, roles.ButtonText]:
        palette.setColor(QPalette.ColorGroup.Disabled, role, disabled)
    return palette


def makeStyleSheet(template: str, appearance: Appearance) -> str:
    """Fill in the colors and sizes in style.qss: @name is a color, @radius is the
    radius of a corner, and @13px is a length that depends on the interface size."""
    radius = CORNER_RADIUS[appearance.corners]
    values = {
        **appearance.colors,
        "radius": f"{appearance.px(radius)}px",
        "largeRadius": f"{appearance.px(radius * 1.6)}px",
    }

    def replace(match):
        length, name = match.groups()
        return f"{appearance.px(int(length))}px" if length else values[name]

    return re.sub(r"@(?:(\d+)px|([A-Za-z]+))", replace, template)
