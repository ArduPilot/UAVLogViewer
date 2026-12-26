import { ProviderViewModel, UrlTemplateImageryProvider } from "cesium";

import maptilerIcon from "@/assets/images/maptiler.png";
import statkartIcon from "@/assets/images/statkart.jpg";
import eniroIcon from "@/assets/images/eniro.png";
import openseamapIcon from "@/assets/images/openseamap.png";

// Default imagery is keyless Esri World Imagery (reliable, no key / domain / rate limits).
const ESRI_WORLD_IMAGERY_URL =
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_CREDIT = "Imagery © Esri, Maxar, Earthstar Geographics";
const MAPTILER_SATELLITE_URL =
    "https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=o3JREHNnXex8WSPPm2BU";

// The maps of the imagery picker: all keyless, without Cesium ion. The first one is the default.
export function createImageryProviders() {
    const esri = new ProviderViewModel({
        name: "Satellite (Esri)",
        iconUrl: maptilerIcon,
        tooltip: "Esri World Imagery (satellite)",
        creationFunction: function () {
            return new UrlTemplateImageryProvider({
                url: ESRI_WORLD_IMAGERY_URL,
                // Esri World Imagery has near-global coverage to z18; z19+ is spotty
                // (returns "Map data not yet available" tiles in rural areas). Cap at 18
                // so Cesium upsamples instead of showing those placeholders.
                maximumLevel: 18,
                credit: ESRI_CREDIT,
            });
        },
    });
    return [
        esri,
        new ProviderViewModel({
            name: "StatKart",
            iconUrl: statkartIcon,
            tooltip: "Kartverket topographic map \nhttps://www.kartverket.no/",
            creationFunction: function () {
                return new UrlTemplateImageryProvider({
                    // opencache.statkart.no was shut down; this is Kartverket's replacement
                    url: "https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/{z}/{y}/{x}.png",
                    credit: "Map tiles by Kartverket.",
                });
            },
        }),
        new ProviderViewModel({
            name: "MapTiler",
            iconUrl: maptilerIcon,
            tooltip: "Maptiler satellite imagery http://maptiler.com/",
            creationFunction: function () {
                return new UrlTemplateImageryProvider({
                    url: MAPTILER_SATELLITE_URL,
                    minimumLevel: 0,
                    maximumLevel: 20,
                    credit: "https://www.maptiler.com/copyright",
                });
            },
        }),
        new ProviderViewModel({
            name: "Eniro",
            iconUrl: eniroIcon,
            tooltip: "Eniro aerial imagery \nhttp://map.eniro.com/",
            creationFunction: function () {
                return new UrlTemplateImageryProvider({
                    url: "/eniro/{z}/{x}/{reverseY}.png",
                    credit: "Map tiles by Eniro.",
                });
            },
        }),
        new ProviderViewModel({
            name: "OpenSeaMap",
            iconUrl: openseamapIcon,
            tooltip: "OpenSeaMap Nautical Maps \nhttp://openseamap.org/",
            parameters: {
                transparent: "true",
                format: "image/png",
            },
            creationFunction: function () {
                return [
                    new UrlTemplateImageryProvider({
                        url: "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
                        credit: "Map tiles by OpenStreetMap.",
                    }),
                    new UrlTemplateImageryProvider({
                        url: "https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png",
                        credit: "Map tiles by OpenSeaMap.",
                    }),
                ];
            },
        }),
    ];
}
