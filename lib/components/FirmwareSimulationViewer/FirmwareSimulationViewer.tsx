import { FirmwareSimulationSchematicViewer } from "@tscircuit/schematic-viewer"
import type { CircuitJson } from "circuit-json"
import {
  AlertTriangle,
  Code2,
  Cpu,
  Hammer,
  Loader2,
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

const formatOwners = (owners: string[]): string =>
  owners.length > 0 ? owners.join(", ") : "UNKNOWN"

const TechnicalValue = (request: {
  label: string
  value: string
  hasFault?: boolean
}) => (
  <div className="rf-rounded rf-border rf-border-slate-200 rf-bg-slate-50 rf-px-2 rf-py-1.5">
    <div className="rf-font-mono rf-text-[8px] rf-font-semibold rf-tracking-wider rf-text-slate-400">
      {request.label}
    </div>
    <div
      className={`rf-mt-0.5 rf-font-mono rf-text-[10px] rf-font-semibold ${
        request.hasFault ? "rf-text-red-700" : "rf-text-slate-700"
      }`}
    >
      {request.value}
    </div>
  </div>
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

  const project = firmwareSimulation?.firmware_project
  const usb = firmwareSimulation?.usb
  const hardwareCheck = firmwareSimulation?.hardware_check
  const resetControl = firmwareSimulation?.reset_control
  const isSourceDirty = firmwareSource?.content !== sourceCode
  const deviceMode = firmwareSimulation?.is_in_bootloader
    ? "SAM-BA"
    : isRunning
      ? "APPLICATION"
      : "OFF"

  return (
    <div className="rf-flex rf-h-full rf-min-h-[620px] rf-bg-slate-50">
      <div className="rf-min-w-0 rf-flex-1 rf-bg-white">
        <FirmwareSimulationSchematicViewer
          circuitJson={circuitJson}
          containerStyle={{ height: "100%" }}
          schematicCss={schematicSvgOptions?.css}
          className={schematicSvgOptions?.className}
          buttons={firmwareSimulation?.buttons ?? []}
          leds={firmwareSimulation?.leds ?? []}
          isPowered={usb?.is_powered === true}
          onButtonChange={(request) =>
            void setPhysicalButton(request.component_name, request.is_pressed)
          }
        />
      </div>

      <aside className="rf-flex rf-w-[420px] rf-flex-none rf-flex-col rf-gap-3 rf-overflow-y-auto rf-border-l rf-border-slate-200 rf-bg-white rf-p-3">
        <header className="rf-flex rf-items-center rf-justify-between rf-gap-3 rf-border-b rf-border-slate-200 rf-pb-3">
          <div className="rf-flex rf-items-center rf-gap-2">
            <Cpu className="rf-h-4 rf-w-4 rf-text-slate-600" />
            <span className="rf-text-sm rf-font-semibold rf-text-slate-900">
              Firmware Bench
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

        <div className="rf-grid rf-grid-cols-3 rf-gap-1.5">
          <TechnicalValue
            label="USB"
            value={usb?.is_connected ? "CONNECTED" : "DISCONNECTED"}
          />
          <TechnicalValue
            label="VBUS"
            value={usb?.is_powered ? "ON" : "OFF"}
            hasFault={firmwareSimulation?.has_power_fault}
          />
          <TechnicalValue
            label="ENUM"
            value={usb?.is_enumerated ? "YES" : "NO"}
            hasFault={firmwareSimulation?.has_hardware_fault}
          />
          <TechnicalValue label="MODE" value={deviceMode} />
          <TechnicalValue label="CPU" value={isRunning ? "RUN" : "HALT"} />
          <TechnicalValue
            label="PCB DRC"
            value={
              hardwareCheck?.is_complete
                ? hardwareCheck.has_errors
                  ? "FAIL"
                  : "PASS"
                : "NOT RUN"
            }
            hasFault={hardwareCheck?.has_errors}
          />
        </div>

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

        {firmwareSource && project && (
          <section className="rf-rounded rf-border rf-border-slate-200 rf-bg-white rf-p-2.5">
            <div className="rf-flex rf-items-center rf-justify-between rf-gap-2">
              <div className="rf-flex rf-items-center rf-gap-2">
                <Code2 className="rf-h-3.5 rf-w-3.5 rf-text-slate-500" />
                <span className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
                  SOURCE
                </span>
              </div>
              <span className="rf-font-mono rf-text-[9px] rf-text-slate-400">
                {firmwareSource.file_path}
              </span>
            </div>
            <textarea
              aria-label="Firmware source code"
              spellCheck={false}
              value={sourceCode}
              onChange={(event) => setSourceCode(event.target.value)}
              className="rf-mt-2 rf-h-56 rf-w-full rf-resize-y rf-rounded rf-border rf-border-slate-300 rf-bg-slate-950 rf-p-2.5 rf-font-mono rf-text-[10px] rf-leading-4 rf-text-slate-100 focus:rf-border-blue-500 focus:rf-outline-none"
            />
            <div className="rf-mt-2 rf-flex rf-items-center rf-justify-between rf-gap-2">
              <span className="rf-font-mono rf-text-[9px] rf-text-slate-500">
                EDITOR={isSourceDirty ? "MODIFIED" : "SAVED"} ARTIFACT=
                {project.is_build_current ? "CURRENT" : "STALE"}
              </span>
              <div className="rf-flex rf-gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isUpdating}
                  onClick={() =>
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
                >
                  <Save className="rf-mr-1.5 rf-h-3 rf-w-3" />
                  Save
                </Button>
                <Button
                  size="sm"
                  disabled={isUpdating}
                  onClick={() =>
                    void runRequest(() => buildFirmware(apiBaseUrl))
                  }
                >
                  <Hammer className="rf-mr-1.5 rf-h-3 rf-w-3" />
                  Build
                </Button>
              </div>
            </div>
            {project.build_output && (
              <pre className="rf-mt-2 rf-max-h-24 rf-overflow-auto rf-whitespace-pre-wrap rf-rounded rf-bg-slate-100 rf-p-2 rf-font-mono rf-text-[9px] rf-text-slate-600">
                {project.build_output}
              </pre>
            )}
          </section>
        )}

        <div className="rf-grid rf-grid-cols-2 rf-gap-2">
          <section className="rf-rounded rf-border rf-border-slate-200 rf-p-2.5">
            <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
              USB HOST
            </div>
            <Button
              variant={usb?.is_connected ? "outline" : "default"}
              size="sm"
              className="rf-mt-2 rf-w-full"
              disabled={isUpdating}
              onClick={() =>
                void runRequest(() =>
                  usb?.is_connected
                    ? disconnectFirmwareUsb(apiBaseUrl)
                    : connectFirmwareUsb({ apiBaseUrl, circuitJson }),
                )
              }
            >
              {usb?.is_connected ? (
                <Unplug className="rf-mr-1.5 rf-h-3.5 rf-w-3.5" />
              ) : (
                <PlugZap className="rf-mr-1.5 rf-h-3.5 rf-w-3.5" />
              )}
              {usb?.is_connected ? "Disconnect" : "Connect"}
            </Button>
          </section>

          <section className="rf-rounded rf-border rf-border-slate-200 rf-p-2.5">
            <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
              RESET
            </div>
            <Button
              variant="outline"
              size="sm"
              className="rf-mt-2 rf-w-full"
              disabled={isUpdating || !resetControl}
              onClick={() =>
                void runRequest(() =>
                  pressFirmwareReset({ apiBaseUrl, circuitJson }),
                )
              }
            >
              <RotateCcw className="rf-mr-1.5 rf-h-3.5 rf-w-3.5" />
              {resetControl?.component_name ?? "N/A"}
            </Button>
          </section>
        </div>

        <section className="rf-rounded rf-border rf-border-slate-200 rf-p-2.5">
          <div className="rf-flex rf-items-center rf-justify-between rf-gap-2">
            <div className="rf-font-mono rf-text-[10px] rf-font-semibold rf-text-slate-700">
              USB PROGRAMMER
            </div>
            <span className="rf-font-mono rf-text-[9px] rf-text-slate-400">
              usb_sam_ba
            </span>
          </div>
          <Button
            className="rf-mt-2 rf-w-full"
            disabled={isUpdating}
            onClick={() =>
              void runRequest(() =>
                createFirmwareSimulation({ apiBaseUrl, circuitJson }),
              )
            }
          >
            <Usb className="rf-mr-1.5 rf-h-3.5 rf-w-3.5" />
            Run Programmer
          </Button>
        </section>

        {hardwareCheck?.is_complete && (
          <section
            className={`rf-rounded rf-border rf-p-2.5 ${
              hardwareCheck.has_errors
                ? "rf-border-red-200 rf-bg-red-50"
                : "rf-border-emerald-200 rf-bg-emerald-50"
            }`}
          >
            <div
              className={`rf-flex rf-items-center rf-gap-2 rf-font-mono rf-text-[10px] rf-font-semibold ${
                hardwareCheck.has_errors
                  ? "rf-text-red-800"
                  : "rf-text-emerald-800"
              }`}
            >
              {hardwareCheck.has_errors ? (
                <ZapOff className="rf-h-3.5 rf-w-3.5" />
              ) : (
                <ShieldCheck className="rf-h-3.5 rf-w-3.5" />
              )}
              PCB_DRC={hardwareCheck.has_errors ? "FAIL" : "PASS"}
            </div>
            {hardwareCheck.issues.map((issue) => (
              <div
                key={issue}
                className="rf-mt-1 rf-font-mono rf-text-[9px] rf-text-red-700"
              >
                {issue}
              </div>
            ))}
            {hardwareCheck.shorts.map((short, index) => (
              <div
                key={`${short.layer}-${short.x_mm}-${short.y_mm}-${index}`}
                className="rf-mt-1.5 rf-rounded rf-border rf-border-red-200 rf-bg-white/70 rf-p-1.5 rf-font-mono rf-text-[9px] rf-text-red-800"
              >
                <div className="rf-flex rf-items-center rf-gap-1 rf-font-semibold">
                  <AlertTriangle className="rf-h-3 rf-w-3" />
                  SHORT {short.layer} X={short.x_mm.toFixed(3)} Y=
                  {short.y_mm.toFixed(3)}
                </div>
                <div>
                  {formatOwners(short.first_owner_labels)} ↔{" "}
                  {formatOwners(short.second_owner_labels)}
                </div>
              </div>
            ))}
          </section>
        )}

        {firmwareSimulation?.programming && (
          <pre className="rf-rounded rf-border rf-border-emerald-200 rf-bg-emerald-50 rf-p-2.5 rf-font-mono rf-text-[9px] rf-whitespace-pre-wrap rf-text-emerald-800">
            {`PROGRAMMER=OK\nMETHOD=${firmwareSimulation.programming.method}\nBYTES=${firmwareSimulation.programming.bytes_written}\nSHA256=${firmwareSimulation.programming.sha256}`}
          </pre>
        )}
      </aside>
    </div>
  )
}
