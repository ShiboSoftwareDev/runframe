import { SchematicViewer } from "@tscircuit/schematic-viewer"
import type { CircuitJson } from "circuit-json"
import {
  AlertTriangle,
  Binary,
  ChevronRight,
  CircleDot,
  Code2,
  Cpu,
  Hammer,
  Lightbulb,
  Loader2,
  PlugZap,
  RotateCcw,
  Save,
  Unplug,
  Usb,
  ZapOff,
} from "lucide-react"
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useState,
} from "react"
import { Button } from "../ui/button"
import {
  buildFirmware,
  connectFirmwareUsb,
  createFirmwareSimulation,
  disconnectFirmwareUsb,
  type FirmwareButtonState,
  type FirmwareDirectSwitchState,
  type FirmwareSource,
  type FirmwareSimulationState,
  getFirmwareSimulation,
  getFirmwareSource,
  pressFirmwareReset,
  saveFirmwareSource,
  updateFirmwareSimulation,
} from "./firmware-simulation-api"

export interface FirmwareSimulationViewerProps {
  circuitJson: CircuitJson
  apiBaseUrl: string
  schematicSvgOptions?: {
    css?: string
    className?: string
  }
}

const startFirmwarePolling = (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
  onState: (firmwareSimulation: FirmwareSimulationState) => void
  onError: (error: Error) => void
}): (() => void) => {
  let isCancelled = false
  let isPolling = false
  const intervalId = window.setInterval(() => {
    if (isPolling) return
    isPolling = true
    void getFirmwareSimulation({
      apiBaseUrl: request.apiBaseUrl,
      circuitJson: request.circuitJson,
    })
      .then((firmwareSimulation) => {
        if (!isCancelled) request.onState(firmwareSimulation)
      })
      .catch((error) => {
        if (!isCancelled) {
          request.onError(
            error instanceof Error
              ? error
              : new Error("Firmware state polling failed"),
          )
        }
      })
      .finally(() => {
        isPolling = false
      })
  }, 180)
  return () => {
    isCancelled = true
    window.clearInterval(intervalId)
  }
}

const formatDisplayStatus = (displayStatus?: string): string =>
  displayStatus?.replaceAll("_", " ").toUpperCase() ?? "INITIALIZING"

const setSwitchPressed = (request: {
  componentName: string
  isPressed: boolean
  onButtonChange: (componentName: string, isPressed: boolean) => void
}) => {
  request.onButtonChange(request.componentName, request.isPressed)
}

const releaseSwitchPointer = (request: {
  event: PointerEvent<HTMLButtonElement>
  componentName: string
  onButtonChange: (componentName: string, isPressed: boolean) => void
}) => {
  if (request.event.currentTarget.hasPointerCapture(request.event.pointerId)) {
    request.event.currentTarget.releasePointerCapture(request.event.pointerId)
  }
  setSwitchPressed({
    componentName: request.componentName,
    isPressed: false,
    onButtonChange: request.onButtonChange,
  })
}

const changeSwitchFromKeyboard = (request: {
  event: KeyboardEvent<HTMLButtonElement>
  componentName: string
  isPressed: boolean
  onButtonChange: (componentName: string, isPressed: boolean) => void
}) => {
  if (request.event.key !== " " && request.event.key !== "Enter") return
  request.event.preventDefault()
  if (request.event.repeat && request.isPressed) return
  setSwitchPressed({
    componentName: request.componentName,
    isPressed: request.isPressed,
    onButtonChange: request.onButtonChange,
  })
}

const PhysicalSwitchRow = (request: {
  button: FirmwareButtonState
  onButtonChange: (componentName: string, isPressed: boolean) => void
}) => (
  <div className="rf-flex rf-items-center rf-gap-2 rf-rounded rf-border rf-border-slate-200 rf-bg-white rf-p-2">
    <CircleDot className="rf-h-4 rf-w-4 rf-flex-none rf-text-slate-500" />
    <div className="rf-min-w-0 rf-flex-1">
      <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
        {request.button.component_name}
      </div>
      <div className="rf-font-mono rf-text-[8px] rf-text-slate-400">
        DIGITAL_INPUT={request.button.is_pressed ? "ACTIVE" : "INACTIVE"}
      </div>
    </div>
    <button
      type="button"
      aria-pressed={request.button.is_pressed}
      className={`rf-rounded rf-border rf-px-2 rf-py-1 rf-font-mono rf-text-[9px] rf-font-semibold rf-transition-colors ${
        request.button.is_pressed
          ? "rf-border-blue-500 rf-bg-blue-50 rf-text-blue-700"
          : "rf-border-slate-300 rf-bg-white rf-text-slate-600 hover:rf-bg-slate-50"
      }`}
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        setSwitchPressed({
          componentName: request.button.component_name,
          isPressed: true,
          onButtonChange: request.onButtonChange,
        })
      }}
      onPointerUp={(event) =>
        releaseSwitchPointer({
          event,
          componentName: request.button.component_name,
          onButtonChange: request.onButtonChange,
        })
      }
      onPointerCancel={(event) =>
        releaseSwitchPointer({
          event,
          componentName: request.button.component_name,
          onButtonChange: request.onButtonChange,
        })
      }
      onKeyDown={(event) =>
        changeSwitchFromKeyboard({
          event,
          componentName: request.button.component_name,
          isPressed: true,
          onButtonChange: request.onButtonChange,
        })
      }
      onKeyUp={(event) =>
        changeSwitchFromKeyboard({
          event,
          componentName: request.button.component_name,
          isPressed: false,
          onButtonChange: request.onButtonChange,
        })
      }
      onBlur={() =>
        setSwitchPressed({
          componentName: request.button.component_name,
          isPressed: false,
          onButtonChange: request.onButtonChange,
        })
      }
    >
      HOLD
    </button>
  </div>
)

const DirectSwitchRow = (request: {
  directSwitch: FirmwareDirectSwitchState
  onSwitchChange: (componentName: string, isClosed: boolean) => void
}) => {
  const isMomentary = request.directSwitch.actuation === "momentary"
  const setClosed = (isClosed: boolean) =>
    request.onSwitchChange(request.directSwitch.component_name, isClosed)
  return (
    <div className="rf-flex rf-items-center rf-gap-2 rf-rounded rf-border rf-border-slate-200 rf-bg-white rf-p-2">
      <CircleDot className="rf-h-4 rf-w-4 rf-flex-none rf-text-slate-500" />
      <div className="rf-min-w-0 rf-flex-1">
        <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
          {request.directSwitch.component_name}
        </div>
        <div className="rf-font-mono rf-text-[8px] rf-text-slate-400">
          CONTACT={request.directSwitch.is_closed ? "CLOSED" : "OPEN"} LOAD=
          {request.directSwitch.led_component_name}
        </div>
      </div>
      <button
        type="button"
        aria-pressed={request.directSwitch.is_closed}
        className={`rf-rounded rf-border rf-px-2 rf-py-1 rf-font-mono rf-text-[9px] rf-font-semibold rf-transition-colors ${
          request.directSwitch.is_closed
            ? "rf-border-blue-500 rf-bg-blue-50 rf-text-blue-700"
            : "rf-border-slate-300 rf-bg-white rf-text-slate-600 hover:rf-bg-slate-50"
        }`}
        onClick={() => {
          if (!isMomentary) setClosed(!request.directSwitch.is_closed)
        }}
        onPointerDown={(event) => {
          if (!isMomentary) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          setClosed(true)
        }}
        onPointerUp={(event) => {
          if (!isMomentary) return
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
          setClosed(false)
        }}
        onPointerCancel={() => {
          if (isMomentary) setClosed(false)
        }}
        onKeyDown={(event) => {
          if (
            isMomentary &&
            (event.key === " " || event.key === "Enter") &&
            !event.repeat
          ) {
            event.preventDefault()
            setClosed(true)
          }
        }}
        onKeyUp={(event) => {
          if (isMomentary && (event.key === " " || event.key === "Enter")) {
            event.preventDefault()
            setClosed(false)
          }
        }}
        onBlur={() => {
          if (isMomentary) setClosed(false)
        }}
      >
        {isMomentary
          ? "HOLD"
          : request.directSwitch.is_closed
            ? "OPEN"
            : "CLOSE"}
      </button>
    </div>
  )
}

const LedRow = (request: {
  componentName: string
  isOn: boolean
  isPowered: boolean
}) => {
  const isOn = request.isPowered && request.isOn
  return (
    <div className="rf-flex rf-items-center rf-gap-2 rf-rounded rf-border rf-border-slate-200 rf-bg-white rf-p-2">
      <Lightbulb className="rf-h-4 rf-w-4 rf-flex-none rf-text-slate-500" />
      <div className="rf-min-w-0 rf-flex-1">
        <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
          {request.componentName}
        </div>
        <div className="rf-font-mono rf-text-[8px] rf-text-slate-400">
          DIGITAL_OUTPUT={isOn ? "HIGH" : "LOW"}
        </div>
      </div>
      <span
        aria-label={`${request.componentName} ${isOn ? "on" : "off"}`}
        className={`rf-h-3.5 rf-w-3.5 rf-rounded-full rf-border ${
          isOn
            ? "rf-border-emerald-300 rf-bg-emerald-500 rf-shadow-[0_0_10px_rgba(16,185,129,0.8)]"
            : "rf-border-slate-300 rf-bg-slate-200"
        }`}
      />
    </div>
  )
}

const HardwareCheck = (request: {
  hardwareCheck: FirmwareSimulationState["hardware_check"]
}) => (
  <div
    className={`rf-mt-2 rf-rounded rf-border rf-p-2 rf-font-mono rf-text-[9px] ${
      request.hardwareCheck.has_errors
        ? "rf-border-red-200 rf-bg-red-50 rf-text-red-800"
        : "rf-border-emerald-200 rf-bg-emerald-50 rf-text-emerald-800"
    }`}
  >
    <div className="rf-flex rf-items-center rf-gap-1.5 rf-font-semibold">
      {request.hardwareCheck.has_errors ? (
        <ZapOff className="rf-h-3.5 rf-w-3.5" />
      ) : (
        <Binary className="rf-h-3.5 rf-w-3.5" />
      )}
      PCB_DRC={request.hardwareCheck.has_errors ? "FAIL" : "PASS"}
    </div>
    {request.hardwareCheck.issues.map((issue) => (
      <div key={issue} className="rf-mt-1">
        {issue}
      </div>
    ))}
    {request.hardwareCheck.shorts.map((short, index) => (
      <div
        key={`${short.layer}-${short.x_mm}-${short.y_mm}-${index}`}
        className="rf-mt-1.5 rf-rounded rf-border rf-border-red-200 rf-bg-white/70 rf-p-1.5"
      >
        <div className="rf-flex rf-items-center rf-gap-1 rf-font-semibold">
          <AlertTriangle className="rf-h-3 rf-w-3" />
          SHORT {short.layer} X={short.x_mm.toFixed(3)} Y=
          {short.y_mm.toFixed(3)}
        </div>
        <div>
          {short.first_owner_labels.join(", ") || "UNKNOWN"} ↔{" "}
          {short.second_owner_labels.join(", ") || "UNKNOWN"}
        </div>
      </div>
    ))}
  </div>
)

interface FirmwareDeviceTreeProps {
  firmwareSimulation: FirmwareSimulationState | null
  firmwareSource: FirmwareSource | null
  sourceCode: string
  isSourceDirty: boolean
  isUpdating: boolean
  onSourceCodeChange: (sourceCode: string) => void
  onButtonChange: (componentName: string, isPressed: boolean) => void
  onDirectSwitchChange: (componentName: string, isClosed: boolean) => void
  onUsbToggle: () => void
  onReset: () => void
  onProgram: () => void
  onSave: () => void
  onBuild: () => void
}

export const FirmwareDeviceTree = (request: FirmwareDeviceTreeProps) => {
  const firmwareSimulation = request.firmwareSimulation
  const usb = firmwareSimulation?.usb
  const project = firmwareSimulation?.firmware_project
  const resetControl = firmwareSimulation?.reset_control
  const isRunning = firmwareSimulation?.is_running === true
  const deviceMode = firmwareSimulation?.is_in_bootloader
    ? "SAM-BA"
    : isRunning
      ? "APPLICATION"
      : "OFF"

  return (
    <div className="rf-space-y-2">
      {firmwareSimulation?.buttons.map((button) => (
        <PhysicalSwitchRow
          key={button.component_name}
          button={button}
          onButtonChange={request.onButtonChange}
        />
      ))}

      {firmwareSimulation?.direct_switches?.map((directSwitch) => (
        <DirectSwitchRow
          key={directSwitch.component_name}
          directSwitch={directSwitch}
          onSwitchChange={request.onDirectSwitchChange}
        />
      ))}

      {firmwareSimulation?.leds.map((led) => (
        <LedRow
          key={led.component_name}
          componentName={led.component_name}
          isOn={led.is_on}
          isPowered={usb?.is_powered === true}
        />
      ))}

      {resetControl && (
        <div className="rf-flex rf-items-center rf-gap-2 rf-rounded rf-border rf-border-slate-200 rf-bg-white rf-p-2">
          <RotateCcw className="rf-h-4 rf-w-4 rf-flex-none rf-text-slate-500" />
          <div className="rf-min-w-0 rf-flex-1">
            <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
              {resetControl.component_name}
            </div>
            <div className="rf-font-mono rf-text-[8px] rf-text-slate-400">
              RESET={resetControl.presses_registered === 1 ? "ARMED" : "IDLE"}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={request.isUpdating}
            onClick={request.onReset}
          >
            PRESS
          </Button>
        </div>
      )}

      <div className="rf-rounded rf-border rf-border-slate-200 rf-bg-white rf-p-2">
        <div className="rf-flex rf-items-center rf-gap-2">
          <Usb className="rf-h-4 rf-w-4 rf-flex-none rf-text-slate-500" />
          <div className="rf-min-w-0 rf-flex-1">
            <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
              {usb?.connector_component_name ?? "USB"}
            </div>
            <div className="rf-font-mono rf-text-[8px] rf-text-slate-400">
              CABLE={usb?.is_connected ? "CONNECTED" : "DISCONNECTED"}
            </div>
          </div>
          <Button
            variant={usb?.is_connected ? "outline" : "default"}
            size="sm"
            disabled={request.isUpdating}
            onClick={request.onUsbToggle}
          >
            {usb?.is_connected ? (
              <Unplug className="rf-mr-1 rf-h-3.5 rf-w-3.5" />
            ) : (
              <PlugZap className="rf-mr-1 rf-h-3.5 rf-w-3.5" />
            )}
            {usb?.is_connected ? "DISCONNECT" : "CONNECT"}
          </Button>
        </div>

        {usb?.is_connected && (
          <div className="rf-ml-2 rf-mt-2 rf-border-l rf-border-slate-300 rf-pl-3">
            <div className="rf-grid rf-grid-cols-3 rf-gap-1.5 rf-font-mono rf-text-[8px]">
              <div className="rf-rounded rf-bg-slate-50 rf-p-1.5">
                VBUS={usb.is_powered ? "ON" : "OFF"}
              </div>
              <div className="rf-rounded rf-bg-slate-50 rf-p-1.5">
                ENUM={usb.is_enumerated ? "YES" : "NO"}
              </div>
              <div className="rf-rounded rf-bg-slate-50 rf-p-1.5">
                PORT={formatDisplayStatus(usb.display_status)}
              </div>
            </div>

            {firmwareSimulation?.hardware_check.is_complete && (
              <HardwareCheck
                hardwareCheck={firmwareSimulation.hardware_check}
              />
            )}

            {usb.is_enumerated && firmwareSimulation ? (
              <div className="rf-mt-2 rf-rounded rf-border rf-border-slate-200 rf-bg-slate-50 rf-p-2">
                <div className="rf-flex rf-items-center rf-gap-2">
                  <ChevronRight className="rf-h-3.5 rf-w-3.5 rf-flex-none rf-text-slate-400" />
                  <Cpu className="rf-h-4 rf-w-4 rf-flex-none rf-text-slate-600" />
                  <div className="rf-min-w-0 rf-flex-1">
                    <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-800">
                      {firmwareSimulation.mcu_component_name ?? "MCU"}
                    </div>
                    <div className="rf-font-mono rf-text-[8px] rf-text-slate-400">
                      MODE={deviceMode} CPU={isRunning ? "RUN" : "HALT"}
                    </div>
                  </div>
                </div>

                <div className="rf-ml-4 rf-mt-2 rf-border-l rf-border-slate-300 rf-pl-3">
                  <div className="rf-flex rf-gap-1.5">
                    <Button
                      size="sm"
                      className="rf-flex-1"
                      disabled={request.isUpdating}
                      onClick={request.onProgram}
                    >
                      <Binary className="rf-mr-1 rf-h-3.5 rf-w-3.5" />
                      PROGRAM
                    </Button>
                    {project && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={request.isUpdating}
                        onClick={request.onBuild}
                      >
                        <Hammer className="rf-mr-1 rf-h-3.5 rf-w-3.5" />
                        BUILD
                      </Button>
                    )}
                  </div>

                  {request.firmwareSource && project && (
                    <details className="rf-mt-2 rf-rounded rf-border rf-border-slate-200 rf-bg-white">
                      <summary className="rf-flex rf-cursor-pointer rf-list-none rf-items-center rf-gap-2 rf-p-2">
                        <Code2 className="rf-h-3.5 rf-w-3.5 rf-text-slate-500" />
                        <span className="rf-min-w-0 rf-flex-1 rf-font-mono rf-text-[9px] rf-font-semibold rf-text-slate-700">
                          {request.firmwareSource.file_path}
                        </span>
                        <span className="rf-font-mono rf-text-[8px] rf-text-slate-400">
                          {request.isSourceDirty
                            ? "MODIFIED"
                            : project.is_build_current
                              ? "CURRENT"
                              : "STALE"}
                        </span>
                      </summary>
                      <div className="rf-border-t rf-border-slate-200 rf-p-2">
                        <textarea
                          aria-label="Firmware source code"
                          spellCheck={false}
                          value={request.sourceCode}
                          onChange={(event) =>
                            request.onSourceCodeChange(event.target.value)
                          }
                          className="rf-h-52 rf-w-full rf-resize-y rf-rounded rf-border rf-border-slate-300 rf-bg-slate-950 rf-p-2.5 rf-font-mono rf-text-[10px] rf-leading-4 rf-text-slate-100 focus:rf-border-blue-500 focus:rf-outline-none"
                        />
                        <div className="rf-mt-2 rf-flex rf-justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={request.isUpdating}
                            onClick={request.onSave}
                          >
                            <Save className="rf-mr-1 rf-h-3.5 rf-w-3.5" />
                            SAVE
                          </Button>
                        </div>
                        {project.build_output && (
                          <pre className="rf-mt-2 rf-max-h-24 rf-overflow-auto rf-whitespace-pre-wrap rf-rounded rf-bg-slate-100 rf-p-2 rf-font-mono rf-text-[9px] rf-text-slate-600">
                            {project.build_output}
                          </pre>
                        )}
                      </div>
                    </details>
                  )}

                  {firmwareSimulation.programming && (
                    <pre className="rf-mt-2 rf-overflow-auto rf-rounded rf-border rf-border-emerald-200 rf-bg-emerald-50 rf-p-2 rf-font-mono rf-text-[8px] rf-whitespace-pre-wrap rf-text-emerald-800">
                      {`PROGRAMMER=OK\nMETHOD=${firmwareSimulation.programming.method}\nBYTES=${firmwareSimulation.programming.bytes_written}\nSHA256=${firmwareSimulation.programming.sha256}`}
                    </pre>
                  )}
                </div>
              </div>
            ) : (
              <div className="rf-mt-2 rf-rounded rf-border rf-border-dashed rf-border-slate-300 rf-p-2 rf-font-mono rf-text-[9px] rf-text-slate-500">
                NO_USB_DEVICE
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export const FirmwareSimulationViewer = ({
  circuitJson,
  apiBaseUrl,
  schematicSvgOptions,
}: FirmwareSimulationViewerProps) => {
  const [firmwareSimulation, setFirmwareSimulation] =
    useState<FirmwareSimulationState | null>(null)
  const [firmwareSource, setFirmwareSource] = useState<FirmwareSource | null>(
    null,
  )
  const [sourceCode, setSourceCode] = useState("")
  const [isUpdating, setIsUpdating] = useState(false)
  const [requestError, setRequestError] = useState<string | null>(null)

  const runRequest = useCallback(
    async (request: () => Promise<FirmwareSimulationState>) => {
      setIsUpdating(true)
      setRequestError(null)
      try {
        const nextState = await request()
        setFirmwareSimulation(nextState)
        return nextState
      } catch (error) {
        setRequestError(
          error instanceof Error ? error.message : "Firmware command failed",
        )
        return null
      } finally {
        setIsUpdating(false)
      }
    },
    [],
  )

  const setPhysicalButton = useCallback(
    async (componentName: string, isPressed: boolean) => {
      try {
        setFirmwareSimulation(
          await updateFirmwareSimulation({
            apiBaseUrl,
            buttonComponentName: componentName,
            isPressed,
          }),
        )
      } catch (error) {
        setRequestError(
          error instanceof Error ? error.message : "GPIO input update failed",
        )
      }
    },
    [apiBaseUrl],
  )

  const setDirectSwitch = useCallback(
    async (componentName: string, isClosed: boolean) => {
      try {
        setFirmwareSimulation(
          await updateFirmwareSimulation({
            apiBaseUrl,
            switchComponentName: componentName,
            isClosed,
          }),
        )
      } catch (error) {
        setRequestError(
          error instanceof Error
            ? error.message
            : "Direct switch update failed",
        )
      }
    },
    [apiBaseUrl],
  )

  useEffect(() => {
    let isCancelled = false
    Promise.allSettled([
      getFirmwareSimulation({ apiBaseUrl, circuitJson }),
      getFirmwareSource(apiBaseUrl),
    ]).then(([simulationResult, sourceResult]) => {
      if (isCancelled) return
      if (simulationResult.status === "fulfilled") {
        setFirmwareSimulation(simulationResult.value)
      } else {
        setRequestError(
          simulationResult.reason instanceof Error
            ? simulationResult.reason.message
            : "Firmware API unavailable",
        )
      }
      if (sourceResult.status === "fulfilled") {
        setFirmwareSource(sourceResult.value)
        setSourceCode(sourceResult.value.content)
      }
    })
    return () => {
      isCancelled = true
    }
  }, [apiBaseUrl, circuitJson])

  const isRunning = firmwareSimulation?.is_running === true

  useEffect(() => {
    if (!isRunning || isUpdating) return
    return startFirmwarePolling({
      apiBaseUrl,
      circuitJson,
      onState: setFirmwareSimulation,
      onError: (error) => setRequestError(error.message),
    })
  }, [apiBaseUrl, circuitJson, isRunning, isUpdating])

  const isSourceDirty = firmwareSource?.content !== sourceCode

  return (
    <div className="rf-flex rf-h-full rf-min-h-[620px] rf-bg-slate-50">
      <div className="rf-min-w-0 rf-flex-1 rf-bg-white">
        <SchematicViewer
          circuitJson={circuitJson}
          containerStyle={{ width: "100%", height: "100%" }}
          css={schematicSvgOptions?.css}
          className={schematicSvgOptions?.className}
        />
      </div>

      <aside className="rf-flex rf-w-[420px] rf-flex-none rf-flex-col rf-gap-3 rf-overflow-y-auto rf-border-l rf-border-slate-200 rf-bg-slate-50 rf-p-3">
        <header className="rf-flex rf-items-center rf-justify-between rf-gap-3">
          <div className="rf-flex rf-items-center rf-gap-2">
            <Cpu className="rf-h-4 rf-w-4 rf-text-slate-600" />
            <span className="rf-text-sm rf-font-semibold rf-text-slate-900">
              I/O
            </span>
          </div>
          <div className="rf-flex rf-items-center rf-gap-2">
            {isUpdating && (
              <Loader2 className="rf-h-3.5 rf-w-3.5 rf-animate-spin rf-text-blue-600" />
            )}
            <span className="rf-font-mono rf-text-[9px] rf-font-semibold rf-text-slate-500">
              {formatDisplayStatus(firmwareSimulation?.display_status)}
            </span>
          </div>
        </header>

        {firmwareSimulation?.is_configured === false && (
          <pre className="rf-rounded rf-border rf-border-amber-200 rf-bg-amber-50 rf-p-2 rf-font-mono rf-text-[10px] rf-whitespace-pre-wrap rf-text-amber-800">
            CONFIG: firmwareSimulationConfigPath missing
          </pre>
        )}

        {(requestError || firmwareSimulation?.error_message) && (
          <pre className="rf-rounded rf-border rf-border-red-200 rf-bg-red-50 rf-p-2 rf-font-mono rf-text-[10px] rf-whitespace-pre-wrap rf-text-red-700">
            {`ERROR: ${requestError ?? firmwareSimulation?.error_message}`}
          </pre>
        )}

        <FirmwareDeviceTree
          firmwareSimulation={firmwareSimulation}
          firmwareSource={firmwareSource}
          sourceCode={sourceCode}
          isSourceDirty={isSourceDirty}
          isUpdating={isUpdating}
          onSourceCodeChange={setSourceCode}
          onButtonChange={(componentName, isPressed) =>
            void setPhysicalButton(componentName, isPressed)
          }
          onDirectSwitchChange={(componentName, isClosed) =>
            void setDirectSwitch(componentName, isClosed)
          }
          onUsbToggle={() =>
            void runRequest(() =>
              firmwareSimulation?.usb.is_connected
                ? disconnectFirmwareUsb(apiBaseUrl)
                : connectFirmwareUsb({ apiBaseUrl, circuitJson }),
            )
          }
          onReset={() =>
            void runRequest(() =>
              pressFirmwareReset({ apiBaseUrl, circuitJson }),
            )
          }
          onProgram={() =>
            void runRequest(() =>
              createFirmwareSimulation({ apiBaseUrl, circuitJson }),
            )
          }
          onBuild={() => void runRequest(() => buildFirmware(apiBaseUrl))}
          onSave={() =>
            void runRequest(async () => {
              const result = await saveFirmwareSource({
                apiBaseUrl,
                sourceCode,
              })
              setFirmwareSource((source) =>
                source ? { ...source, content: sourceCode } : source,
              )
              return result
            })
          }
        />
      </aside>
    </div>
  )
}
