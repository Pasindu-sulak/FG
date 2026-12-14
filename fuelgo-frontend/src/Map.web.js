import React, { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
export default function Map({ point, rider, set }) {
  const div = useRef(),
    map = useRef(),
    callback = useRef()
  callback.current = set
  useEffect(() => {
    const m = (map.current = L.map(div.current))
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(m)
    m.on('click', (e) =>
      callback.current?.({ latitude: e.latlng.lat, longitude: e.latlng.lng }),
    )
    return () => m.remove()
  }, [])
  useEffect(() => {
    const m = map.current,
      markers = [point, rider]
        .filter(Boolean)
        .map(({ latitude, longitude }, i) =>
          L.circleMarker([latitude, longitude], {
            color: 'white',
            fillColor: i ? '#095cea' : '#df192e',
            fillOpacity: 1,
            radius: 10,
          }).addTo(m),
        )
    m.fitBounds(L.featureGroup(markers).getBounds(), {
      maxZoom: 15,
      padding: [32, 32],
    })
    return () => markers.forEach((x) => x.remove())
  }, [point.latitude, point.longitude, rider?.latitude, rider?.longitude])
  return <div ref={div} style={{ height: 290, borderRadius: 16, zIndex: 0 }} />
}
