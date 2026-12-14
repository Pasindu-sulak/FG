import React, { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { WebView } from 'react-native-webview'
import { T } from './ui'

const html = `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<style>html,body,#map{height:100%;margin:0;background:#eef0f3}</style>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
<script>
const send = value => window.ReactNativeWebView.postMessage(JSON.stringify(value));
if (!window.L) {
  document.getElementById('map').textContent = 'Map unavailable. Check your internet connection.';
} else {
  const map = L.map('map');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© OpenStreetMap contributors'
  }).addTo(map);
  const delivery = L.circleMarker([0,0], {color:'#df192e', fillOpacity:1}).addTo(map);
  delivery.bindTooltip('Delivery');
  const driver = L.circleMarker([0,0], {color:'#095cea', fillOpacity:1});
  driver.bindTooltip('Rider');
  let initialized = false;
  let following = false;
  window.updateMap = ({point, rider, editable}) => {
    const destination = [point.latitude, point.longitude];
    delivery.setLatLng(destination);
    if (rider) {
      driver.setLatLng([rider.latitude, rider.longitude]).addTo(map);
      if (!following || !map.getBounds().contains(driver.getLatLng()))
        map.fitBounds([destination, driver.getLatLng()], {padding:[30,30],maxZoom:16});
      following = true;
    } else {
      driver.remove();
      if (!initialized || following || !map.getBounds().contains(destination))
        map.setView(destination, 15);
      following = false;
    }
    initialized = true;
    map.off('click');
    if (editable) map.on('click', e => send({latitude:e.latlng.lat, longitude:e.latlng.lng}));
  };
  send({ready:true});
}
</script>`
const source = { html, baseUrl: 'https://fuelgo.local/' }

export default function Map({ point, rider, set }) {
  const web = useRef()
  const update = () => {
    const pin = ({ latitude, longitude }) => ({ latitude, longitude })
    const data = { point: pin(point), rider: rider && pin(rider), editable: !!set }
    web.current?.injectJavaScript('window.updateMap?.(' + JSON.stringify(data) + ');true;')
  }
  useEffect(update, [point.latitude, point.longitude, rider?.latitude, rider?.longitude, !!set])
  return (
    <View style={{ height: 318, borderRadius: 16, overflow: 'hidden' }}>
      <WebView ref={web} source={source} originWhitelist={['*']}
        onShouldStartLoadWithRequest={({ url }) => url === 'about:blank' || url === source.baseUrl}
        onMessage={({ nativeEvent }) => {
          try {
            const value = JSON.parse(nativeEvent.data)
            if (value.ready) update()
            else if (Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90 &&
              Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180)
              set?.({ latitude: value.latitude, longitude: value.longitude })
          } catch {}
        }}
      />
      <T size={12}>{set ? 'Tap the map to select a location.' : rider ? 'Red · Delivery    Blue · Rider' : 'Red · Delivery'}</T>
    </View>
  )
}
