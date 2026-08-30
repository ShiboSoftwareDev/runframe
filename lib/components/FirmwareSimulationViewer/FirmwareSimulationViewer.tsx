import { SchematicViewer } from "@tscircuit/schematic-viewer"
import type { CircuitJson } from "circuit-json"
import {
  CheckCircle2,
  Code2,
  Cpu,
  Hammer,
  Loader2,
  Pause,
  Play,
  PlugZap,
  RotateCcw,
  Save,
  Unplug,
  Usb,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { Button } from "../ui/button"
import {
  buildFirmware,
  connectFirmwareUsb,
  createFirmwareSimulation,
  disconnectFirmwareUsb,
  enterFirmwareBootloader,
  type FirmwareSource,
  type FirmwareSimulationState,
  getFirmwareSimulation,
  getFirmwareSource,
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
    error: "Action failed",
  }

const StepNumber = ({ number }: { number: number }) => (
  <span className="rf-flex rf-h-5 rf-w-5 rf-flex-none rf-items-center rf-justify-center rf-rounded-full rf-bg-slate-900 rf-text-[10px] rf-font-semibold rf-text-white">
    {number}
  </span>
)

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
  const [isAutoRunning, setIsAutoRunning] = useState(false)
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
      } else if (simulationResult.status === "fulfilled") {
        if (simulationResult.value.is_configured) {
          setRequestError(
            sourceResult.reason instanceof Error
              ? sourceResult.reason.message
              : "Firmware source editing is not configured",
          )
        }
      }
    })
    return () => {
      isCancelled = true
    }
  }, [apiBaseUrl])

  const isRunning = firmwareSimulation?.is_running === true

  useEffect(() => {
    if (!isAutoRunning || !isRunning || isUpdating) return
    const timeout = window.setTimeout(async () => {
      try {
        setFirmwareSimulation(
          await updateFirmwareSimulation({
            apiBaseUrl,
            advanceTimeMs: 50,
          }),
        )
      } catch (error) {
        setIsAutoRunning(false)
        setRequestError(
          error instanceof Error ? error.message : "Firmware clock stopped",
        )
      }
    }, 180)
    return () => window.clearTimeout(timeout)
  }, [
    apiBaseUrl,
    firmwareSimulation?.virtual_time_ms,
    isAutoRunning,
    isRunning,
    isUpdating,
  ])

  const project = firmwareSimulation?.firmware_project
  const usb = firmwareSimulation?.usb
  const isSourceDirty = firmwareSource?.content !== sourceCode
  const canProgram =
    usb?.is_connected === true &&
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

      <aside className="rf-flex rf-w-[420px] rf-flex-none rf-flex-col rf-gap-4 rf-overflow-y-auto rf-border-l rf-border-slate-200 rf-bg-white rf-p-4">
        <div className="rf-flex rf-items-start rf-justify-between rf-gap-3">
          <div>
            <div className="rf-flex rf-items-center rf-gap-2 rf-text-sm rf-font-semibold rf-text-slate-900">
              <Cpu className="rf-h-4 rf-w-4" />
              Firmware Workbench
            </div>
            <p className="rf-mt-1 rf-text-xs rf-leading-5 rf-text-slate-500">
              Edit, build, plug in, program, and operate the same board.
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
                isRunning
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
            <span>USB: {usb?.is_connected ? "plugged in" : "unplugged"}</span>
            <span>Power: {usb?.is_powered ? "on" : "off"}</span>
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
                USB supplies power and exposes the SAM-BA bootloader.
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
                  : connectFirmwareUsb(apiBaseUrl),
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
          {usb?.is_connected && usb.device_mode === "application" && (
            <Button
              variant="outline"
              size="sm"
              className="rf-mt-2 rf-w-full"
              disabled={isUpdating}
              onClick={() => {
                setIsAutoRunning(false)
                runRequest(() => enterFirmwareBootloader(apiBaseUrl))
              }}
            >
              <RotateCcw className="rf-mr-2 rf-h-4 rf-w-4" />
              Enter bootloader
            </Button>
          )}
        </section>

        <section className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-white rf-p-3">
          <div className="rf-flex rf-items-center rf-gap-2">
            <StepNumber number={3} />
            <Usb className="rf-h-4 rf-w-4 rf-text-slate-500" />
            <div>
              <h3 className="rf-text-xs rf-font-semibold rf-text-slate-800">
                Program over USB
              </h3>
              <p className="rf-text-[10px] rf-text-slate-500">
                Transfer the built binary, then execute the application.
              </p>
            </div>
          </div>
          <Button
            disabled={isUpdating || !canProgram}
            onClick={() =>
              runRequest(async () => {
                const result = await createFirmwareSimulation({
                  apiBaseUrl,
                  circuitJson,
                })
                setIsAutoRunning(true)
                return result
              })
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
              {project
                ? "Build the source and plug in USB to enable programming."
                : "Plug in USB to enable programming."}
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
              <h3 className="rf-text-xs rf-font-semibold rf-text-slate-800">
                Operate the running board
              </h3>
            </div>

            <div className="rf-mt-3">
              <h4 className="rf-text-[10px] rf-font-semibold rf-uppercase rf-tracking-wide rf-text-slate-500">
                Switches
              </h4>
              <div className="rf-mt-2 rf-space-y-2">
                {firmwareSimulation.buttons.map((button) => (
                  <button
                    type="button"
                    key={button.component_name}
                    disabled={isUpdating}
                    onClick={() =>
                      runRequest(() =>
                        updateFirmwareSimulation({
                          apiBaseUrl,
                          buttonComponentName: button.component_name,
                          isPressed: !button.is_pressed,
                        }),
                      )
                    }
                    className={`rf-flex rf-w-full rf-items-center rf-justify-between rf-rounded-lg rf-border rf-px-3 rf-py-2 rf-text-left rf-text-sm rf-font-medium rf-transition-colors disabled:rf-opacity-50 ${
                      button.is_pressed
                        ? "rf-border-blue-500 rf-bg-blue-50 rf-text-blue-700"
                        : "rf-border-slate-200 rf-bg-white rf-text-slate-700 hover:rf-bg-slate-50"
                    }`}
                  >
                    <span>{button.component_name}</span>
                    <span className="rf-text-xs">
                      {button.is_pressed ? "Pressed" : "Released"}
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
                          ? "rf-border-red-300 rf-bg-red-500 rf-shadow-[0_0_12px_rgba(239,68,68,0.8)]"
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

            <div className="rf-mt-3">
              <div className="rf-flex rf-items-center rf-justify-between">
                <h4 className="rf-text-[10px] rf-font-semibold rf-uppercase rf-tracking-wide rf-text-slate-500">
                  MCU clock
                </h4>
                <span className="rf-font-mono rf-text-xs rf-text-slate-600">
                  {firmwareSimulation.virtual_time_ms} ms
                </span>
              </div>
              <Button
                variant={isAutoRunning ? "default" : "outline"}
                size="sm"
                className="rf-mt-2 rf-w-full"
                onClick={() => setIsAutoRunning((value) => !value)}
              >
                {isAutoRunning ? (
                  <Pause className="rf-mr-2 rf-h-3 rf-w-3" />
                ) : (
                  <Play className="rf-mr-2 rf-h-3 rf-w-3" />
                )}
                {isAutoRunning ? "Pause virtual clock" : "Run continuously"}
              </Button>
              <div className="rf-mt-2 rf-grid rf-grid-cols-3 rf-gap-2">
                {[1, 10, 100].map((milliseconds) => (
                  <Button
                    key={milliseconds}
                    variant="outline"
                    size="sm"
                    disabled={isUpdating || isAutoRunning}
                    onClick={() =>
                      runRequest(() =>
                        updateFirmwareSimulation({
                          apiBaseUrl,
                          advanceTimeMs: milliseconds,
                        }),
                      )
                    }
                  >
                    +{milliseconds}ms
                  </Button>
                ))}
              </div>
            </div>
          </section>
        )}
      </aside>
    </div>
  )
}
