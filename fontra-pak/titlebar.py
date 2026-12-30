"""The bar at the top of the main window. It has the way home, the menus of the page,
the tabs, and on Windows also the buttons of the window: there it replaces the title
bar of the system.

This is only about how things look and where they are; fontwindow.py knows what
happens when they are used.
"""

import sys

from PyQt6.QtCore import QPointF, QRectF, QSize, Qt, pyqtSignal
from PyQt6.QtGui import QColor, QPainter, QPainterPath, QPen
from PyQt6.QtWidgets import (
    QAbstractButton,
    QHBoxLayout,
    QSizePolicy,
    QTabBar,
    QToolButton,
    QWidget,
)

from appearance import CORNER_RADIUS, Appearance
from translations import translate

BAR_HEIGHT = 36
MAX_TAB_WIDTH = 230
CLOSE_COLOR = QColor("#c42b1c")  # what Windows uses


def _lines(*lines) -> QPainterPath:
    path = QPainterPath()
    for (x, y), *points in lines:
        path.moveTo(x, y)
        for point in points:
            path.lineTo(*point)
    return path


def _folder() -> QPainterPath:
    path = QPainterPath()
    path.moveTo(2, 12)
    path.lineTo(2, 4)
    path.quadTo(2, 3, 3, 3)
    path.lineTo(6, 3)
    path.lineTo(7.5, 5)
    path.lineTo(13, 5)
    path.quadTo(14, 5, 14, 6)
    path.lineTo(14, 12)
    path.quadTo(14, 13, 13, 13)
    path.lineTo(3, 13)
    path.quadTo(2, 13, 2, 12)
    path.closeSubpath()
    return path


def _lockedFolder() -> QPainterPath:
    path = _folder()
    path.addRect(6, 8.7, 4, 2.6)
    path.moveTo(6.9, 8.7)
    path.arcTo(6.9, 6.7, 2.2, 2.6, 180, -180)
    return path


# In a square of 16 by 16
SHAPES = {
    "close": lambda: _lines(((3.5, 3.5), (12.5, 12.5)), ((12.5, 3.5), (3.5, 12.5))),
    "minimize": lambda: _lines(((3, 8), (13, 8))),
    "maximize": lambda: _lines(
        ((3.5, 3.5), (12.5, 3.5), (12.5, 12.5), (3.5, 12.5), (3.5, 3.5))
    ),
    "restore": lambda: _lines(
        ((3.5, 5.5), (10.5, 5.5), (10.5, 12.5), (3.5, 12.5), (3.5, 5.5)),
        ((5.5, 5.5), (5.5, 3.5), (12.5, 3.5), (12.5, 10.5), (10.5, 10.5)),
    ),
    "plus": lambda: _lines(((8, 3), (8, 13)), ((3, 8), (13, 8))),
    "folder": _folder,
    "lockedFolder": _lockedFolder,
}
FILLED_SHAPES = {"folder", "lockedFolder"}


class IconButton(QAbstractButton):
    """A button that draws its icon in the colors of the theme"""

    def __init__(self, shape: str, toolTip: str, size=(30, 28), iconSize=16):
        super().__init__()
        self.shape = shape
        self.baseSize = size
        self.baseIconSize = iconSize
        self.appearance = Appearance()
        self.menu = None
        self.isHovered = False  # also set by the title bar, see NativeFrame
        self.isPlain = True  # no rounded corners: a button of the window
        self.isSelected = False
        self.icon_ = None
        self.setToolTip(toolTip)
        self.setAccessibleName(toolTip)
        self.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed)

    def setAppearance(self, appearance: Appearance):
        self.appearance = appearance
        width, height = self.baseSize
        self.setFixedSize(appearance.px(width), appearance.px(height))
        self.update()

    def setShape(self, shape: str):
        self.shape = shape
        self.update()

    def setHovered(self, isHovered: bool):
        if self.isHovered != isHovered:
            self.isHovered = isHovered
            self.update()

    def enterEvent(self, event):
        self.setHovered(True)
        super().enterEvent(event)

    def leaveEvent(self, event):
        self.setHovered(False)
        super().leaveEvent(event)

    def mousePressEvent(self, event):
        if self.menu is not None and event.button() == Qt.MouseButton.LeftButton:
            self.menu.exec(self.mapToGlobal(self.rect().bottomLeft()))
            self.setHovered(False)
        else:
            super().mousePressEvent(event)

    def paintEvent(self, event):
        appearance = self.appearance
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        color = appearance.color("foreground")
        isActive = self.isHovered or self.isDown()
        if isActive or self.isSelected:
            background = QColor(color)
            background.setAlphaF(0.16 if self.isDown() else 0.1)
            if self.isPlain and self.shape == "close":
                background, color = CLOSE_COLOR, QColor("white")
            elif self.isSelected:
                background = appearance.color("accent")
                background.setAlphaF(0.25)
            painter.setPen(Qt.PenStyle.NoPen)
            painter.setBrush(background)
            radius = (
                0 if self.isPlain else appearance.px(CORNER_RADIUS[appearance.corners])
            )
            painter.drawRoundedRect(QRectF(self.rect()), radius, radius)

        size = appearance.px(self.baseIconSize)
        if self.icon_ is not None:
            x, y = (self.width() - size) // 2, (self.height() - size) // 2
            self.icon_.paint(painter, x, y, size, size)
            return
        scale = size / 16
        painter.translate(self.width() / 2, self.height() / 2)
        painter.scale(scale, scale)
        painter.translate(-8, -8)
        pen = QPen(color, 1.1)
        pen.setCapStyle(Qt.PenCapStyle.RoundCap)
        pen.setJoinStyle(Qt.PenJoinStyle.RoundJoin)
        painter.setPen(pen)
        fill = QColor(color)
        fill.setAlphaF(0.18)
        painter.setBrush(fill if self.shape in FILLED_SHAPES else Qt.BrushStyle.NoBrush)
        painter.drawPath(SHAPES[self.shape]())


class MenuButton(QToolButton):
    """The name of a menu, either a menu of our own or one of the page"""

    entered = pyqtSignal()

    def __init__(self, title: str, menu=None):
        super().__init__()
        self.setObjectName("menuButton")
        self.setText(title.replace("&", "&&"))
        self.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Expanding)
        if menu is not None:
            self.setMenu(menu)
            self.setPopupMode(QToolButton.ToolButtonPopupMode.InstantPopup)

    def setOpen(self, isOpen: bool):
        if self.property("open") != isOpen:
            self.setProperty("open", isOpen)
            self.style().unpolish(self)
            self.style().polish(self)

    def enterEvent(self, event):
        super().enterEvent(event)
        self.entered.emit()


class Tabs(QTabBar):
    def __init__(self):
        super().__init__()
        self.appearance = Appearance()
        self.setObjectName("tabs")
        self.setDrawBase(False)
        self.setExpanding(False)
        self.setMovable(True)
        self.setUsesScrollButtons(True)
        self.setElideMode(Qt.TextElideMode.ElideRight)
        self.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.setSizePolicy(QSizePolicy.Policy.Maximum, QSizePolicy.Policy.Expanding)

    def setAppearance(self, appearance: Appearance):
        self.appearance = appearance
        for index in range(self.count()):
            self.closeButton(index).setAppearance(appearance)
        self.updateGeometry()

    def closeButton(self, index: int) -> IconButton:
        return self.tabButton(index, QTabBar.ButtonPosition.RightSide)

    def tabInserted(self, index: int):
        super().tabInserted(index)
        button = IconButton("close", translate("Close"), (18, 18), 11)
        button.isPlain = False
        button.setAppearance(self.appearance)
        button.clicked.connect(lambda: self.closeTabOfButton(button))
        self.setTabButton(index, QTabBar.ButtonPosition.RightSide, button)

    def closeTabOfButton(self, button):
        for index in range(self.count()):
            if self.closeButton(index) is button:
                self.tabCloseRequested.emit(index)
                return

    def mouseReleaseEvent(self, event):
        index = self.tabAt(event.pos())
        if event.button() == Qt.MouseButton.MiddleButton and index >= 0:
            self.tabCloseRequested.emit(index)
        super().mouseReleaseEvent(event)

    def tabSizeHint(self, index: int) -> QSize:
        hint = super().tabSizeHint(index)
        hint.setWidth(min(hint.width(), self.appearance.px(MAX_TAB_WIDTH)))
        return hint

    def minimumTabSizeHint(self, index: int) -> QSize:
        hint = super().minimumTabSizeHint(index)
        hint.setWidth(min(hint.width(), self.appearance.px(90)))
        return hint

    def setAtHome(self, isAtHome: bool):
        """A tab bar always has a current tab, but at home, none is open"""
        if self.property("atHome") != isAtHome:
            self.setProperty("atHome", isAtHome)
            self.style().unpolish(self)
            self.style().polish(self)


class TitleBar(QWidget):
    """Home, menus, tabs, a button to open fonts, and what belongs to the window"""

    menuRequested = pyqtSignal(int)
    menuDismissed = pyqtSignal()

    def __init__(self, appIcon):
        super().__init__()
        self.setObjectName("titleBar")
        self.setAttribute(Qt.WidgetAttribute.WA_StyledBackground)
        self.menuButtons: list[MenuButton] = []
        self.currentMenus: list = []
        self.openMenuIndex = -1
        self.menusWidth = 0
        self.maximizeNatively = None  # see NativeFrame

        self.homeButton = IconButton("plus", translate("Home"), (38, 30), 22)
        self.homeButton.icon_ = appIcon
        self.homeButton.isPlain = False

        self.menus = QWidget()
        self.menusLayout = QHBoxLayout(self.menus)
        self.menusLayout.setContentsMargins(0, 0, 0, 0)
        self.menusLayout.setSpacing(0)
        self.menusLayout.setAlignment(Qt.AlignmentFlag.AlignLeft)

        self.divider = QWidget()
        self.divider.setObjectName("divider")
        self.divider.setFixedWidth(1)
        self.divider.setAttribute(Qt.WidgetAttribute.WA_StyledBackground)

        self.tabs = Tabs()
        self.openButton = IconButton(
            "plus", translate("New or open font"), (30, 28), 14
        )
        self.openButton.isPlain = False
        self.folderButton = IconButton("folder", "", (32, 28), 17)
        self.folderButton.isPlain = False
        self.folderButton.hide()

        self.minimizeButton = IconButton(
            "minimize", translate("Minimize"), (46, BAR_HEIGHT), 14
        )
        self.maximizeButton = IconButton(
            "maximize", translate("Maximize"), (46, BAR_HEIGHT), 14
        )
        self.closeButton = IconButton("close", translate("Close"), (46, BAR_HEIGHT), 14)
        self.windowButtons = [
            self.minimizeButton,
            self.maximizeButton,
            self.closeButton,
        ]
        self.minimizeButton.clicked.connect(lambda: self.window().showMinimized())
        self.maximizeButton.clicked.connect(self.toggleMaximized)
        self.closeButton.clicked.connect(lambda: self.window().close())
        self.showWindowButtons(False)

        layout = QHBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(2)
        layout.addSpacing(4)
        layout.addWidget(self.homeButton)
        layout.addWidget(self.menus)
        layout.addSpacing(6)
        layout.addWidget(self.divider)
        layout.addSpacing(6)
        layout.addWidget(self.tabs, 0)
        layout.addWidget(self.openButton)
        layout.addStretch(1)
        layout.addWidget(self.folderButton)
        layout.addSpacing(4)
        for button in self.windowButtons:
            layout.addWidget(button)
        layout.setSpacing(0)

    def setAppearance(self, appearance: Appearance):
        self.setFixedHeight(appearance.px(BAR_HEIGHT))
        self.divider.setFixedHeight(appearance.px(18))
        for button in [
            self.homeButton,
            self.openButton,
            self.folderButton,
            *self.windowButtons,
        ]:
            button.setAppearance(appearance)
        self.tabs.setAppearance(appearance)
        self.menusWidth = 0
        self.updateMenusWidth()

    def showWindowButtons(self, onOff: bool):
        for button in self.windowButtons:
            button.setVisible(onOff)

    def toggleMaximized(self):
        window = self.window()
        if self.maximizeNatively is not None:
            self.maximizeNatively(not window.isMaximized())
        elif window.isMaximized():
            window.showNormal()
        else:
            window.showMaximized()

    def windowStateChanged(self):
        isMaximized = self.window().isMaximized()
        self.maximizeButton.setShape("restore" if isMaximized else "maximize")
        self.maximizeButton.setToolTip(
            translate("Restore") if isMaximized else translate("Maximize")
        )

    # Menus

    def setMenus(self, menus: list):
        """Show menus of our own, as (title, QMenu), or the titles of the menus of a
        page: then we only tell that the user wants to open one."""
        if menus == self.currentMenus:
            return
        self.currentMenus = list(menus)
        for button in self.menuButtons:
            self.menusLayout.removeWidget(button)
            button.hide()
            button.deleteLater()
        self.menuButtons = []
        self.openMenuIndex = -1
        for index, item in enumerate(menus):
            if isinstance(item, tuple):
                button = MenuButton(*item)
            else:
                button = MenuButton(item)
                button.pressed.connect(
                    lambda index=index: self.menuRequested.emit(index)
                )
                button.entered.connect(lambda index=index: self.menuEntered(index))
            self.menusLayout.addWidget(button)
            self.menuButtons.append(button)
        self.updateMenusWidth()

    def updateMenusWidth(self):
        # Pages don't all have the same menus. The tabs would move under the mouse if
        # this became narrower.
        width = sum(button.sizeHint().width() for button in self.menuButtons)
        self.menusWidth = max(self.menusWidth, width)
        self.menus.setFixedWidth(self.menusWidth)

    def menuEntered(self, index: int):
        # Once a menu is open, the others open when the mouse gets there
        if self.openMenuIndex >= 0 and self.openMenuIndex != index:
            self.menuRequested.emit(index)

    def menuChanged(self, openIndex: int):
        self.openMenuIndex = openIndex
        for index, button in enumerate(self.menuButtons):
            button.setOpen(index == openIndex)

    def dismissMenu(self):
        if self.openMenuIndex >= 0:
            self.menuDismissed.emit()

    def mousePressEvent(self, event):
        self.dismissMenu()
        super().mousePressEvent(event)

    def isDragArea(self, position) -> bool:
        """Whether the window can be moved here: there is nothing to click"""
        child = self.childAt(position)
        return child in {None, self.menus, self.divider}


if sys.platform == "win32":
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    user32.GetWindowLongPtrW.restype = ctypes.c_ssize_t
    user32.GetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int]
    user32.SetWindowLongPtrW.restype = ctypes.c_ssize_t
    user32.SetWindowLongPtrW.argtypes = [
        wintypes.HWND,
        ctypes.c_int,
        ctypes.c_ssize_t,
    ]
    user32.PostMessageW.argtypes = [
        wintypes.HWND,
        wintypes.UINT,
        wintypes.WPARAM,
        wintypes.LPARAM,
    ]
    user32.IsZoomed.argtypes = [wintypes.HWND]
    user32.GetDpiForWindow.argtypes = [wintypes.HWND]
    user32.SetWindowPos.argtypes = [
        wintypes.HWND,
        wintypes.HWND,
        *([ctypes.c_int] * 4),
        wintypes.UINT,
    ]

    class AppBarData(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("hWnd", wintypes.HWND),
            ("uCallbackMessage", wintypes.UINT),
            ("uEdge", wintypes.UINT),
            ("rc", wintypes.RECT),
            ("lParam", wintypes.LPARAM),
        ]

    class Margins(ctypes.Structure):
        _fields_ = [(name, ctypes.c_int) for name in ["left", "right", "top", "bottom"]]

    WM_NCCALCSIZE, WM_NCHITTEST = 0x0083, 0x0084
    WM_NCMOUSEMOVE, WM_NCMOUSELEAVE = 0x00A0, 0x02A2
    WM_NCLBUTTONDOWN, WM_NCLBUTTONUP, WM_NCLBUTTONDBLCLK = 0x00A1, 0x00A2, 0x00A3
    MESSAGES = {
        WM_NCCALCSIZE,
        WM_NCHITTEST,
        WM_NCMOUSEMOVE,
        WM_NCMOUSELEAVE,
        WM_NCLBUTTONDOWN,
        WM_NCLBUTTONUP,
        WM_NCLBUTTONDBLCLK,
    }
    WM_SYSCOMMAND, SC_MAXIMIZE, SC_RESTORE = 0x0112, 0xF030, 0xF120
    HTCLIENT, HTCAPTION, HTMAXBUTTON = 1, 2, 9
    # Left, right, top, bottom, as bits
    EDGES = {1: 10, 2: 11, 4: 12, 5: 13, 6: 14, 8: 15, 9: 16, 10: 17}
    GWL_STYLE = -16
    # A title bar and a frame, although we don't show them: without these styles,
    # Windows doesn't animate the window, or snap it to the sides of the screen.
    WINDOW_STYLES = 0x00C00000 | 0x00040000 | 0x00080000 | 0x00020000 | 0x00010000
    SM_CXSIZEFRAME, SM_CXPADDEDBORDER = 32, 92
    ABM_GETSTATE, ABM_GETTASKBARPOS, ABS_AUTOHIDE = 4, 5, 1

    class NativeFrame:
        """Let our title bar replace the one of Windows, for a window that has
        FramelessWindowHint. The window must pass on its native events."""

        def __init__(self, window, titleBar: TitleBar):
            self.window = window
            self.titleBar = titleBar
            titleBar.showWindowButtons(True)
            titleBar.maximizeNatively = self.maximize

        def maximize(self, onOff: bool):
            # Without a frame, Qt only makes the window as large as the screen. For
            # Windows it wouldn't be maximized, so that a double click on the bar, or
            # dragging it down, wouldn't restore it.
            command = SC_MAXIMIZE if onOff else SC_RESTORE
            user32.PostMessageW(int(self.window.winId()), WM_SYSCOMMAND, command, 0)

        def apply(self):
            """To be called when the window is shown, or when it got a new handle"""
            handle = int(self.window.winId())
            style = user32.GetWindowLongPtrW(handle, GWL_STYLE)
            if style & WINDOW_STYLES != WINDOW_STYLES:
                user32.SetWindowLongPtrW(handle, GWL_STYLE, style | WINDOW_STYLES)
                # Same place, same size, but with a new frame
                user32.SetWindowPos(handle, None, 0, 0, 0, 0, 0x0037)
            # This gives the window its shadow and its rounded corners
            margins = Margins(0, 0, 0, 1)
            ctypes.windll.dwmapi.DwmExtendFrameIntoClientArea(
                wintypes.HWND(handle), ctypes.byref(margins)
            )

        def frameWidth(self, handle) -> int:
            dpi = user32.GetDpiForWindow(handle)
            return sum(
                user32.GetSystemMetricsForDpi(metric, dpi)
                for metric in [SM_CXSIZEFRAME, SM_CXPADDEDBORDER]
            )

        def handle(self, message) -> tuple[bool, int] | None:
            msg = wintypes.MSG.from_address(int(message))
            if msg.message not in MESSAGES or not msg.hWnd:
                return None
            if msg.message == WM_NCCALCSIZE:
                return self.calculateSize(msg)
            if msg.message == WM_NCHITTEST:
                return True, self.hitTest(msg)
            return self.handleMouse(msg)

        def calculateSize(self, msg):
            if not msg.wParam:
                return None
            if user32.IsZoomed(msg.hWnd) and not self.window.isFullScreen():
                # Windows makes a maximized window larger than the screen, to hide
                # its frame
                rect = wintypes.RECT.from_address(msg.lParam)
                frame = self.frameWidth(msg.hWnd)
                rect.left += frame
                rect.top += frame
                rect.right -= frame
                rect.bottom -= frame
                self.leaveRoomForTaskbar(rect)
            return True, 0

        def leaveRoomForTaskbar(self, rect):
            # A task bar that hides itself only appears if the mouse can reach it
            data = AppBarData()
            data.cbSize = ctypes.sizeof(data)
            appBarMessage = ctypes.windll.shell32.SHAppBarMessage
            if not appBarMessage(ABM_GETSTATE, ctypes.byref(data)) & ABS_AUTOHIDE:
                return
            if appBarMessage(ABM_GETTASKBARPOS, ctypes.byref(data)):
                side = ["left", "top", "right", "bottom"][data.uEdge]
                delta = 2 if side in {"left", "top"} else -2
                setattr(rect, side, getattr(rect, side) + delta)

        def hitTest(self, msg) -> int:
            # In pixels of the screen, and these can be negative
            x = ctypes.c_short(msg.lParam & 0xFFFF).value
            y = ctypes.c_short((msg.lParam >> 16) & 0xFFFF).value
            rect = wintypes.RECT()
            user32.GetWindowRect(wintypes.HWND(msg.hWnd), ctypes.byref(rect))
            isFullScreen = self.window.isFullScreen()
            isMaximized = user32.IsZoomed(msg.hWnd)
            frame = self.frameWidth(msg.hWnd)
            if not isFullScreen and not isMaximized:
                # A bit narrower than usual, as this is a part of our contents
                edge = max(4, frame * 2 // 3)
                bits = (
                    (1 if x < rect.left + edge else 0)
                    | (2 if x >= rect.right - edge else 0)
                    | (4 if y < rect.top + edge else 0)
                    | (8 if y >= rect.bottom - edge else 0)
                )
                if bits in EDGES:
                    return EDGES[bits]
            offset = frame if isMaximized and not isFullScreen else 0
            ratio = self.window.devicePixelRatioF()
            position = QPointF(
                (x - rect.left - offset) / ratio, (y - rect.top - offset) / ratio
            ).toPoint()
            titleBar = self.titleBar
            if not titleBar.isVisible():
                return HTCLIENT
            position = titleBar.mapFrom(self.window, position)
            if not titleBar.rect().contains(position):
                return HTCLIENT
            if titleBar.childAt(position) is titleBar.maximizeButton:
                return HTMAXBUTTON  # shows the layouts of Windows 11
            return HTCAPTION if titleBar.isDragArea(position) else HTCLIENT

        def handleMouse(self, msg):
            # Because of HTMAXBUTTON, Qt doesn't know about the mouse on this button
            button = self.titleBar.maximizeButton
            isOnButton = msg.message != WM_NCMOUSELEAVE and msg.wParam == HTMAXBUTTON
            button.setHovered(isOnButton)
            if msg.message == WM_NCLBUTTONDOWN:
                self.titleBar.dismissMenu()
            if isOnButton and msg.message in {WM_NCLBUTTONDOWN, WM_NCLBUTTONDBLCLK}:
                return True, 0
            if isOnButton and msg.message == WM_NCLBUTTONUP:
                button.setHovered(False)
                self.titleBar.toggleMaximized()
                return True, 0
            return None
