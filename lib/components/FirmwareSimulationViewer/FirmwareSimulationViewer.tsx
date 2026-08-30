import { SchematicViewer } from "@tscircuit/schematic-viewer"
import type { CircuitJson } from "circuit-json"
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Cpu,
  Hammer,
  Loader2,
  Play,
  PlugZap,
  RotateCcw,
  Save,
  ShieldCheck,
  Unplug,
  Usb,
  ZapOff,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { Button } from "../ui/button"
import {
  buildFirmware,
  connectFirmwareUsb,
  createFirmwareSimulation,
  disconnectFirmwareUsb,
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

const statusLabels: Record<FirmwareSimulationState["display_status"], string> =
  {
    not_configured: "Not configured",
    stopped: "USB unplugged",
    building: "Building firmware",
    programming: "Programming over USB",
    bootloader: "SAM-BA bootloader",
    ready: "Application running",
    power_fault: "USB overcurrent fault",
    hardware_fault: "Hardware check failed",
    error: "Action failed",
  }

const StepNumber = ({ number }: { number: number }) => (
  <span className="rf-flex rf-h-5 rf-w-5 rf-flex-none rf-items-center rf-justify-center rf-rounded-full rf-bg-slate-900 rf-text-[10px] rf-font-semibold rf-text-white">
    {number}
  </span>
)

const formatOwners = (owners: string[]): string =>
  owners.length > 0 ? owners.join(", ") : "unknown copper"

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
          error instanceof Error ? error.message : "Firmware simulation failed",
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
          error instanceof Error ? error.message : "Physical switch failed",
        )
      }
    },
    [apiBaseUrl],
  )

  useEffect(() => {
    let isCancelled = false
    Promise.allSettled([
      getFirmwareSimulation(apiBaseUrl),
      getFirmwareSource(apiBaseUrl),
    ]).then(([simulationResult, sourceResult]) => {
      if (isCancelled) return
      if (simulationResult.status === "fulfilled") {
        setFirmwareSimulation(simulationResult.value)
      } else {
        setRequestError(
          simulationResult.reason instanceof Error
            ? simulationResult.reason.message
            : "Unable to load firmware simulation",
        )
      }
      if (sourceResult.status === "fulfilled") {
        setFirmwareSource(sourceResult.value)
        setSourceCode(sourceResult.value.content)
      } else if (
        simulationResult.status === "fulfilled" &&
        simulationResult.value.is_configured
      ) {
        setRequestError(
          sourceResult.reason instanceof Error
            ? sourceResult.reason.message
            : "Firmware source editing is not configured",
        )
      }
    })
    return () => {
      isCancelled = true
    }
  }, [apiBaseUrl])

  const isRunning = firmwareSimulation?.is_running === true

  useEffect(() => {
    if (!isRunning || isUpdating) return
    let isCancelled = false
    const timeout = window.setTimeout(async () => {
      try {
        const nextState = await getFirmwareSimulation(apiBaseUrl)
        if (!isCancelled) setFirmwareSimulation(nextState)
      } catch (error) {
        if (!isCancelled) {
          setRequestError(
            error instanceof Error
              ? error.message
              : "Firmware execution stopped",
          )
        }
      }
    }, 180)
    return () => {
      isCancelled = true
      window.clearTimeout(timeout)
    }
  }, [apiBaseUrl, firmwareSimulation?.virtual_time_ms, isRunning, isUpdating])

  const project = firmwareSimulation?.firmware_project
  const usb = firmwareSimulation?.usb
  const hardwareCheck = firmwareSimulation?.hardware_check
  const resetControl = firmwareSimulation?.reset_control
  const isSourceDirty = firmwareSource?.content !== sourceCode
  const canProgram =
    hardwareCheck?.status === "passed" &&
    usb?.is_enumerated === true &&
    usb.device_mode === "sam_ba_bootloader" &&
    (project?.is_build_current ?? true)

  return (
    <div className="rf-flex rf-h-full rf-min-h-[620px] rf-bg-slate-50">
      <div className="rf-min-w-0 rf-flex-1 rf-bg-white">
        <SchematicViewer
          circuitJson={circuitJson}
          containerStyle={{ height: "100%" }}
          css={schematicSvgOptions?.css}
          className={schematicSvgOptions?.className}
        />
      </div>

      <aside className="rf-flex rf-w-[430px] rf-flex-none rf-flex-col rf-gap-4 rf-overflow-y-auto rf-border-l rf-border-slate-200 rf-bg-white rf-p-4">
        <div className="rf-flex rf-items-start rf-justify-between rf-gap-3">
          <div>
            <div className="rf-flex rf-items-center rf-gap-2 rf-text-sm rf-font-semibold rf-text-slate-900">
              <Cpu className="rf-h-4 rf-w-4" />
              Firmware Workbench
            </div>
            <p className="rf-mt-1 rf-text-xs rf-leading-5 rf-text-slate-500">
              Physical wiring controls what can power, enumerate, and run.
            </p>
          </div>
          {isUpdating && (
            <Loader2 className="rf-h-4 rf-w-4 rf-flex-none rf-animate-spin rf-text-blue-600" />
          )}
        </div>

        <div className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-slate-50 rf-p-3">
          <div className="rf-flex rf-items-center rf-justify-between rf-gap-2">
            <span className="rf-text-xs rf-font-medium rf-text-slate-500">
              Bench status
            </span>
            <span
              className={`rf-rounded-full rf-px-2 rf-py-1 rf-text-[11px] rf-font-medium ${
                firmwareSimulation?.display_status === "power_fault" ||
                firmwareSimulation?.display_status === "hardware_fault"
                  ? "rf-bg-red-100 rf-text-red-700"
                  : isRunning
                    ? "rf-bg-emerald-100 rf-text-emerald-700"
                    : usb?.is_connected
                      ? "rf-bg-blue-100 rf-text-blue-700"
                      : "rf-bg-slate-200 rf-text-slate-600"
              }`}
            >
              {firmwareSimulation
                ? statusLabels[firmwareSimulation.display_status]
                : "Connecting"}
            </span>
          </div>
          <div className="rf-mt-2 rf-grid rf-grid-cols-2 rf-gap-2 rf-text-[10px] rf-text-slate-600">
            <span>
              USB cable: {usb?.is_connected ? "plugged in" : "unplugged"}
            </span>
            <span>VBUS power: {usb?.is_powered ? "present" : "off"}</span>
            <span>
              USB device: {usb?.is_enumerated ? "enumerated" : "not enumerated"}
            </span>
            <span>Host port: {usb?.port_status.replaceAll("_", " ")}</span>
          </div>
        </div>

        {firmwareSimulation?.is_configured === false && (
          <div className="rf-rounded-lg rf-border rf-border-amber-200 rf-bg-amber-50 rf-p-3 rf-text-xs rf-leading-5 rf-text-amber-800">
            Add <code>firmwareSimulationConfigPath</code> to
            <code className="rf-ml-1">tscircuit.config.json</code>.
          </div>
        )}

        {(requestError || firmwareSimulation?.error_message) && (
          <div className="rf-rounded-lg rf-border rf-border-red-200 rf-bg-red-50 rf-p-3 rf-text-xs rf-whitespace-pre-wrap rf-text-red-700">
            {requestError ?? firmwareSimulation?.error_message}
          </div>
        )}

        {firmwareSource && project && (
          <section className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-white rf-p-3">
            <div className="rf-flex rf-items-center rf-gap-2">
              <StepNumber number={1} />
              <Code2 className="rf-h-4 rf-w-4 rf-text-slate-500" />
              <div>
                <h3 className="rf-text-xs rf-font-semibold rf-text-slate-800">
                  Write the program
                </h3>
                <p className="rf-font-mono rf-text-[9px] rf-text-slate-500">
                  {firmwareSource.file_path}
                </p>
              </div>
            </div>
            <textarea
              aria-label="Firmware source code"
              spellCheck={false}
              value={sourceCode}
              onChange={(event) => setSourceCode(event.target.value)}
              className="rf-mt-3 rf-h-56 rf-w-full rf-resize-y rf-rounded-md rf-border rf-border-slate-300 rf-bg-slate-950 rf-p-3 rf-font-mono rf-text-[10px] rf-leading-4 rf-text-slate-100 focus:rf-border-blue-500 focus:rf-outline-none"
            />
            <div className="rf-mt-3 rf-flex rf-items-center rf-justify-between rf-gap-2">
              <span
                className={`rf-text-[10px] rf-font-medium ${
                  project.is_build_current && !isSourceDirty
                    ? "rf-text-emerald-700"
                    : "rf-text-amber-700"
                }`}
              >
                {isSourceDirty
                  ? "Unsaved changes"
                  : project.is_build_current
                    ? "Artifact matches source"
                    : "Source needs a build"}
              </span>
              <Button
                size="sm"
                disabled={isUpdating}
                onClick={() =>
                  runRequest(async () => {
                    await saveFirmwareSource({ apiBaseUrl, sourceCode })
                    const result = await buildFirmware(apiBaseUrl)
                    setFirmwareSource((source) =>
                      source ? { ...source, content: sourceCode } : source,
                    )
                    return result
                  })
                }
              >
                {isUpdating ? (
                  <Loader2 className="rf-mr-2 rf-h-3 rf-w-3 rf-animate-spin" />
                ) : (
                  <>
                    <Save className="rf-mr-1 rf-h-3 rf-w-3" />
                    <Hammer className="rf-mr-2 rf-h-3 rf-w-3" />
                  </>
                )}
                Save &amp; Build
              </Button>
            </div>
            {project.build_output && (
              <pre className="rf-mt-2 rf-max-h-28 rf-overflow-auto rf-whitespace-pre-wrap rf-rounded rf-bg-slate-100 rf-p-2 rf-text-[9px] rf-text-slate-600">
                {project.build_output}
              </pre>
            )}
          </section>
        )}

        <section className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-white rf-p-3">
          <div className="rf-flex rf-items-center rf-gap-2">
            <StepNumber number={2} />
            <PlugZap className="rf-h-4 rf-w-4 rf-text-slate-500" />
            <div>
              <h3 className="rf-text-xs rf-font-semibold rf-text-slate-800">
                Plug in the board
              </h3>
              <p className="rf-text-[10px] rf-text-slate-500">
                Copper and netlist checks run before the host applies VBUS.
              </p>
            </div>
          </div>
          <Button
            variant={usb?.is_connected ? "outline" : "default"}
            size="sm"
            className="rf-mt-3 rf-w-full"
            disabled={isUpdating}
            onClick={() =>
              runRequest(() =>
                usb?.is_connected
                  ? disconnectFirmwareUsb(apiBaseUrl)
                  : connectFirmwareUsb({ apiBaseUrl, circuitJson }),
              )
            }
          >
            {usb?.is_connected ? (
              <Unplug className="rf-mr-2 rf-h-4 rf-w-4" />
            ) : (
              <PlugZap className="rf-mr-2 rf-h-4 rf-w-4" />
            )}
            {usb?.is_connected ? "Unplug USB cable" : "Plug USB cable"}
          </Button>
        </section>

        {hardwareCheck && hardwareCheck.status !== "unchecked" && (
          <section
            className={`rf-rounded-lg rf-border rf-p-3 ${
              hardwareCheck.status === "passed"
                ? "rf-border-emerald-200 rf-bg-emerald-50"
                : "rf-border-red-200 rf-bg-red-50"
            }`}
          >
            <div
              className={`rf-flex rf-items-center rf-gap-2 rf-text-xs rf-font-semibold ${
                hardwareCheck.status === "passed"
                  ? "rf-text-emerald-800"
                  : "rf-text-red-800"
              }`}
            >
              {hardwareCheck.status === "passed" ? (
                <ShieldCheck className="rf-h-4 rf-w-4" />
              ) : (
                <ZapOff className="rf-h-4 rf-w-4" />
              )}
              {hardwareCheck.status === "passed"
                ? "Physical hardware checks passed"
                : "Physical hardware fault"}
            </div>
            {hardwareCheck.issues.length > 0 && (
              <ul className="rf-mt-2 rf-list-disc rf-space-y-1 rf-pl-4 rf-text-[10px] rf-leading-4 rf-text-red-700">
                {hardwareCheck.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}
            {hardwareCheck.shorts.map((short, index) => (
              <div
                key={`${short.layer}-${short.x_mm}-${short.y_mm}-${index}`}
                className="rf-mt-2 rf-rounded rf-border rf-border-red-200 rf-bg-white/70 rf-p-2 rf-text-[10px] rf-leading-4 rf-text-red-800"
              >
                <div className="rf-flex rf-items-center rf-gap-1 rf-font-semibold">
                  <AlertTriangle className="rf-h-3 rf-w-3" />
                  Short on {short.layer} copper
                </div>
                <div>
                  {formatOwners(short.first_owner_labels)} ↔{" "}
                  {formatOwners(short.second_owner_labels)}
                </div>
                <div className="rf-font-mono">
                  x={short.x_mm.toFixed(3)}mm, y={short.y_mm.toFixed(3)}mm
                </div>
              </div>
            ))}
          </section>
        )}

        {usb?.is_powered && resetControl && (
          <section className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-white rf-p-3">
            <div className="rf-flex rf-items-center rf-gap-2">
              <RotateCcw className="rf-h-4 rf-w-4 rf-text-slate-500" />
              <div>
                <h3 className="rf-text-xs rf-font-semibold rf-text-slate-800">
                  Physical reset switch
                </h3>
                <p className="rf-text-[10px] rf-text-slate-500">
                  Double-press within {resetControl.max_interval_ms}ms to enter
                  the USB bootloader.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="rf-mt-3 rf-w-full"
              disabled={isUpdating}
              onClick={() =>
                runRequest(() =>
                  pressFirmwareReset({ apiBaseUrl, circuitJson }),
                )
              }
            >
              <RotateCcw className="rf-mr-2 rf-h-4 rf-w-4" />
              Press {resetControl.component_name}
            </Button>
            {resetControl.presses_registered === 1 && (
              <p className="rf-mt-2 rf-text-[10px] rf-font-medium rf-text-amber-700">
                Reset pressed once. Press it again now to enter SAM-BA.
              </p>
            )}
          </section>
        )}

        <section className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-white rf-p-3">
          <div className="rf-flex rf-items-center rf-gap-2">
            <StepNumber number={3} />
            <Usb className="rf-h-4 rf-w-4 rf-text-slate-500" />
            <div>
              <h3 className="rf-text-xs rf-font-semibold rf-text-slate-800">
                Program over USB
              </h3>
              <p className="rf-text-[10px] rf-text-slate-500">
                Available only when the physical bootloader enumerates.
              </p>
            </div>
          </div>
          <Button
            disabled={isUpdating || !canProgram}
            onClick={() =>
              runRequest(() =>
                createFirmwareSimulation({ apiBaseUrl, circuitJson }),
              )
            }
            className="rf-mt-3 rf-w-full"
          >
            {isUpdating ? (
              <Loader2 className="rf-mr-2 rf-h-4 rf-w-4 rf-animate-spin" />
            ) : (
              <Usb className="rf-mr-2 rf-h-4 rf-w-4" />
            )}
            Program Firmware over USB
          </Button>
          {!canProgram && !isRunning && (
            <p className="rf-mt-2 rf-text-[10px] rf-text-slate-500">
              {hardwareCheck?.status === "failed"
                ? "Fix the reported hardware faults before programming."
                : !project?.is_build_current
                  ? "Build the current source before programming."
                  : "Plug in USB and enter the bootloader with the reset switch."}
            </p>
          )}
        </section>

        {firmwareSimulation?.programming && (
          <div className="rf-rounded-lg rf-border rf-border-emerald-200 rf-bg-emerald-50 rf-p-3">
            <div className="rf-flex rf-items-center rf-gap-2 rf-text-xs rf-font-semibold rf-text-emerald-800">
              <CheckCircle2 className="rf-h-4 rf-w-4" />
              USB programming verified
            </div>
            <div className="rf-mt-2 rf-text-xs rf-text-emerald-700">
              {firmwareSimulation.programming.bytes_written} bytes written
            </div>
            <div className="rf-mt-1 rf-break-all rf-font-mono rf-text-[9px] rf-leading-4 rf-text-emerald-700">
              {firmwareSimulation.programming.sha256}
            </div>
          </div>
        )}

        {isRunning && (
          <section className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-white rf-p-3">
            <div className="rf-flex rf-items-center rf-gap-2">
              <StepNumber number={4} />
              <Play className="rf-h-4 rf-w-4 rf-text-slate-500" />
              <div>
                <h3 className="rf-text-xs rf-font-semibold rf-text-slate-800">
                  Operate the powered board
                </h3>
                <p className="rf-text-[10px] rf-text-slate-500">
                  The MCU runs continuously. Remove power or use the reset
                  switch to stop/restart it.
                </p>
              </div>
            </div>

            <div className="rf-mt-3">
              <h4 className="rf-text-[10px] rf-font-semibold rf-uppercase rf-tracking-wide rf-text-slate-500">
                Momentary switches
              </h4>
              <div className="rf-mt-2 rf-space-y-2">
                {firmwareSimulation.buttons.map((button) => (
                  <button
                    type="button"
                    key={button.component_name}
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId)
                      void setPhysicalButton(button.component_name, true)
                    }}
                    onPointerUp={(event) => {
                      event.currentTarget.releasePointerCapture(event.pointerId)
                      void setPhysicalButton(button.component_name, false)
                    }}
                    onPointerCancel={() =>
                      void setPhysicalButton(button.component_name, false)
                    }
                    onKeyDown={(event) => {
                      if (
                        !event.repeat &&
                        (event.key === " " || event.key === "Enter")
                      ) {
                        void setPhysicalButton(button.component_name, true)
                      }
                    }}
                    onKeyUp={(event) => {
                      if (event.key === " " || event.key === "Enter") {
                        void setPhysicalButton(button.component_name, false)
                      }
                    }}
                    className={`rf-flex rf-w-full rf-items-center rf-justify-between rf-rounded-lg rf-border rf-px-3 rf-py-2 rf-text-left rf-text-sm rf-font-medium rf-transition-colors ${
                      button.is_pressed
                        ? "rf-border-blue-500 rf-bg-blue-50 rf-text-blue-700"
                        : "rf-border-slate-200 rf-bg-white rf-text-slate-700 hover:rf-bg-slate-50"
                    }`}
                  >
                    <span>{button.component_name}</span>
                    <span className="rf-text-xs">
                      {button.is_pressed ? "Pressed" : "Press and hold"}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rf-mt-3">
              <h4 className="rf-text-[10px] rf-font-semibold rf-uppercase rf-tracking-wide rf-text-slate-500">
                LEDs
              </h4>
              <div className="rf-mt-2 rf-grid rf-grid-cols-2 rf-gap-2">
                {firmwareSimulation.leds.map((led) => (
                  <div
                    key={led.component_name}
                    className="rf-flex rf-items-center rf-gap-2 rf-rounded-lg rf-border rf-border-slate-200 rf-bg-white rf-p-3"
                  >
                    <span
                      className={`rf-h-4 rf-w-4 rf-rounded-full rf-border ${
                        led.is_on
                          ? "rf-border-emerald-300 rf-bg-emerald-500 rf-shadow-[0_0_12px_rgba(16,185,129,0.8)]"
                          : "rf-border-slate-300 rf-bg-slate-200"
                      }`}
                    />
                    <div>
                      <div className="rf-text-xs rf-font-medium rf-text-slate-700">
                        {led.component_name}
                      </div>
                      <div className="rf-text-[10px] rf-text-slate-500">
                        {led.is_on ? "On" : "Off"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </aside>
    </div>
  )
}
