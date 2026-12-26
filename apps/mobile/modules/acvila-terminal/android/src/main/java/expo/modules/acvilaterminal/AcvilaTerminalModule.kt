package expo.modules.acvilaterminal

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AcvilaTerminalModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AcvilaTerminalSurface")

    // Bumped when native hardware-keyboard handling changes; surfaced in the JS debug
    // logs so a stale native binary is distinguishable from a broken key pipeline.
    Constants(
      "hardwareKeyRevision" to 2,
      "outputRevision" to 1,
    )

    View(AcvilaTerminalView::class) {
      AsyncFunction("writeOutput") { view: AcvilaTerminalView, data: String, reset: Boolean ->
        view.writeOutput(data, reset)
      }

      // The Android input field already clears after every change.
      AsyncFunction("resetInput") { _: AcvilaTerminalView -> }

      Prop("terminalKey") { view: AcvilaTerminalView, terminalKey: String ->
        view.terminalKey = terminalKey
      }

      Prop("initialBuffer") { view: AcvilaTerminalView, initialBuffer: String ->
        view.initialBuffer = initialBuffer
      }

      Prop("fontSize") { view: AcvilaTerminalView, fontSize: Double ->
        view.fontSize = fontSize.toFloat()
      }

      Prop("fontFamily") { view: AcvilaTerminalView, fontFamily: String ->
        view.fontFamily = fontFamily
      }

      Prop("focusRequest") { view: AcvilaTerminalView, focusRequest: Double ->
        view.focusRequest = focusRequest
      }

      Prop("readOnly") { view: AcvilaTerminalView, readOnly: Boolean ->
        view.readOnly = readOnly
      }

      Prop("autoFocus") { view: AcvilaTerminalView, autoFocus: Boolean ->
        view.autoFocus = autoFocus
      }

      Prop("appearanceScheme") { view: AcvilaTerminalView, appearanceScheme: String ->
        view.appearanceScheme = appearanceScheme
      }

      Prop("themeConfig") { view: AcvilaTerminalView, themeConfig: String ->
        view.themeConfig = themeConfig
      }

      Prop("backgroundColor") { view: AcvilaTerminalView, backgroundColor: String ->
        view.backgroundColorHex = backgroundColor
      }

      Prop("foregroundColor") { view: AcvilaTerminalView, foregroundColor: String ->
        view.foregroundColorHex = foregroundColor
      }

      Prop("mutedForegroundColor") { view: AcvilaTerminalView, mutedForegroundColor: String ->
        view.mutedForegroundColorHex = mutedForegroundColor
      }

      Prop("captureRequest") { view: AcvilaTerminalView, request: Double ->
        view.captureRequest = request
      }

      Prop("sharedGrid") { view: AcvilaTerminalView, sharedGrid: List<Int> ->
        view.sharedGrid = sharedGrid
      }
      Events("onInput", "onResize", "onCapture")

      OnViewDidUpdateProps { view: AcvilaTerminalView ->
        view.applyPendingBuffer()
      }

      OnViewDestroys { view: AcvilaTerminalView ->
        view.cleanup()
      }
    }
  }
}
