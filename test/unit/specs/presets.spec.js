import Menu from '@/components/SideBarMessageMenu.vue'
import Plotly from '@/components/Plotly.vue'

jest.mock('@/components/Globals.js', () => ({ store: {} }))
jest.mock('plotly.js', () => ({}))
jest.mock('d3', () => ({}))

describe('indexed message presets', () => {
    it('shows saved presets only for available instances and fields', () => {
        const esc = { complexFields: { Volt: true } }
        const menu = {
            messageTypes: { 'ESC[9]': esc, 'ESC[16]': esc },
            messagePresets: {},
            userPresets: {
                single: [['ESC[9].Volt']],
                double: [['ESC[16].Volt']],
                missing: [['ESC[17].Volt']],
                unknown: [['ESC[16].Curr']]
            },
            isAvailable: Menu.methods.isAvailable
        }
        const presets = Menu.computed.availableMessagePresets.call(menu)
        expect(Object.keys(presets).sort()).toEqual(['double', 'single'])
    })

    it('requests missing indexed messages before plotting a preset', () => {
        const plot = {
            state: { messages: { 'ESC[9]': {} } },
            waitForMessages: jest.fn(() => new Promise(() => {}))
        }
        Plotly.methods.addPlots.call(plot, [['ESC[9].Volt'], ['ESC[1].Volt'], ['ESC[16].Volt'], ['ESC[23].Volt']])
        expect(plot.waitForMessages).toHaveBeenCalledWith(['ESC[1]', 'ESC[16]', 'ESC[23]'])
    })
})
