import { SchematicViewer } from "@tscircuit/schematic-viewer"
import type { CircuitJson } from "circuit-json"
import { CheckCircle2, CircleStop, Cpu, Loader2, Play, Usb } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { Button } from "../ui/button"
import {
  createFirmwareSimulation,
  deleteFirmwareSimulation,
  getFirmwareSimulation,
  type FirmwareSimulationState,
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
    stopped: "Ready to program",
    programming: "Programming over USB",
    ready: "Firmware running",
    error: "Simulation error",
  }

export const FirmwareSimulationViewer = ({
  circuitJson,
  apiBaseUrl,
  schematicSvgOptions,
}: FirmwareSimulationViewerProps) => {
  const [firmwareSimulation, setFirmwareSimulation] =
    useState<FirmwareSimulationState | null>(null)
  const [isUpdating, setIsUpdating] = useState(false)
  const [requestError, setRequestError] = useState<string | null>(null)

  const runRequest = useCallback(
    async (request: () => Promise<FirmwareSimulationState>) => {
      setIsUpdating(true)
      setRequestError(null)
      try {
        setFirmwareSimulation(await request())
      } catch (error) {
        setRequestError(
          error instanceof Error ? error.message : "Firmware simulation failed",
        )
      } finally {
        setIsUpdating(false)
      }
    },
    [],
  )

  useEffect(() => {
    runRequest(() => getFirmwareSimulation(apiBaseUrl))
  }, [apiBaseUrl, runRequest])

  const isRunning = firmwareSimulation?.is_running === true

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

      <aside className="rf-flex rf-w-[360px] rf-flex-none rf-flex-col rf-gap-4 rf-overflow-y-auto rf-border-l rf-border-slate-200 rf-bg-white rf-p-4">
        <div className="rf-flex rf-items-start rf-justify-between rf-gap-3">
          <div>
            <div className="rf-flex rf-items-center rf-gap-2 rf-text-sm rf-font-semibold rf-text-slate-900">
              <Cpu className="rf-h-4 rf-w-4" />
              Firmware Simulation
            </div>
            <p className="rf-mt-1 rf-text-xs rf-leading-5 rf-text-slate-500">
              Program and interact with this board in a persistent Renode MCU
              session.
            </p>
          </div>
          {isUpdating && (
            <Loader2 className="rf-h-4 rf-w-4 rf-flex-none rf-animate-spin rf-text-blue-600" />
          )}
        </div>

        <div className="rf-rounded-lg rf-border rf-border-slate-200 rf-bg-slate-50 rf-p-3">
          <div className="rf-flex rf-items-center rf-justify-between rf-gap-2">
            <span className="rf-text-xs rf-font-medium rf-text-slate-500">
              Status
            </span>
            <span
              className={`rf-rounded-full rf-px-2 rf-py-1 rf-text-[11px] rf-font-medium ${
                isRunning
                  ? "rf-bg-emerald-100 rf-text-emerald-700"
                  : "rf-bg-slate-200 rf-text-slate-600"
              }`}
            >
              {firmwareSimulation
                ? statusLabels[firmwareSimulation.display_status]
                : "Connecting"}
            </span>
          </div>
          {firmwareSimulation?.mcu_component_name && (
            <div className="rf-mt-2 rf-text-xs rf-text-slate-600">
              MCU: {firmwareSimulation.mcu_component_name}
            </div>
          )}
          {firmwareSimulation?.firmware_file_path && (
            <div className="rf-mt-1 rf-break-all rf-font-mono rf-text-[10px] rf-text-slate-500">
              {firmwareSimulation.firmware_file_path}
            </div>
          )}
        </div>

        {firmwareSimulation?.is_configured === false && (
          <div className="rf-rounded-lg rf-border rf-border-amber-200 rf-bg-amber-50 rf-p-3 rf-text-xs rf-leading-5 rf-text-amber-800">
            Add <code>firmwareSimulationConfigPath</code> to
            <code className="rf-ml-1">tscircuit.config.json</code> to connect a
            firmware image and its Renode hardware bindings.
          </div>
        )}

        {(requestError || firmwareSimulation?.error_message) && (
          <div className="rf-rounded-lg rf-border rf-border-red-200 rf-bg-red-50 rf-p-3 rf-text-xs rf-text-red-700">
            {requestError ?? firmwareSimulation?.error_message}
          </div>
        )}

        {!isRunning && firmwareSimulation?.is_configured && (
          <Button
            disabled={isUpdating}
            onClick={() =>
              runRequest(() =>
                createFirmwareSimulation({ apiBaseUrl, circuitJson }),
              )
            }
            className="rf-w-full"
          >
            {isUpdating ? (
              <Loader2 className="rf-mr-2 rf-h-4 rf-w-4 rf-animate-spin" />
            ) : (
              <Usb className="rf-mr-2 rf-h-4 rf-w-4" />
            )}
            Program Firmware over USB
          </Button>
        )}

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
          <>
            <section>
              <h3 className="rf-text-xs rf-font-semibold rf-uppercase rf-tracking-wide rf-text-slate-500">
                Switches
              </h3>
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
            </section>

            <section>
              <h3 className="rf-text-xs rf-font-semibold rf-uppercase rf-tracking-wide rf-text-slate-500">
                LEDs
              </h3>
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
            </section>

            <section>
              <div className="rf-flex rf-items-center rf-justify-between">
                <h3 className="rf-text-xs rf-font-semibold rf-uppercase rf-tracking-wide rf-text-slate-500">
                  Virtual time
                </h3>
                <span className="rf-font-mono rf-text-xs rf-text-slate-600">
                  {firmwareSimulation.virtual_time_ms} ms
                </span>
              </div>
              <div className="rf-mt-2 rf-grid rf-grid-cols-3 rf-gap-2">
                {[1, 10, 100].map((milliseconds) => (
                  <Button
                    key={milliseconds}
                    variant="outline"
                    size="sm"
                    disabled={isUpdating}
                    onClick={() =>
                      runRequest(() =>
                        updateFirmwareSimulation({
                          apiBaseUrl,
                          advanceTimeMs: milliseconds,
                        }),
                      )
                    }
                  >
                    <Play className="rf-mr-1 rf-h-3 rf-w-3" />+{milliseconds}
                    ms
                  </Button>
                ))}
              </div>
            </section>

            <Button
              variant="outline"
              disabled={isUpdating}
              onClick={() =>
                runRequest(() => deleteFirmwareSimulation(apiBaseUrl))
              }
              className="rf-w-full"
            >
              <CircleStop className="rf-mr-2 rf-h-4 rf-w-4" />
              Stop Simulation
            </Button>
          </>
        )}
      </aside>
    </div>
  )
}
