import React, { useEffect, useRef } from 'react'
import MapView, { Marker } from 'react-native-maps'
import { blue } from './ui'
export default function Map({ point, rider, set }) {
  const ref = useRef()
  useEffect(() => {
    if (rider)
      ref.current?.fitToCoordinates([point, rider], {
        edgePadding: { top: 50, bottom: 50, left: 50, right: 50 },
      })
    else
      ref.current?.animateToRegion(
        { ...point, latitudeDelta: 0.012, longitudeDelta: 0.012 },
        300,
      )
  }, [point.latitude, point.longitude, rider?.latitude, rider?.longitude])
  return (
    <MapView
      ref={ref}
      style={{ height: 290, borderRadius: 16 }}
      initialRegion={{ ...point, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
      onPress={(e) => set?.(e.nativeEvent.coordinate)}
    >
      <Marker
        coordinate={point}
        title="Delivery"
        draggable={!!set}
        onDragEnd={(e) => set?.(e.nativeEvent.coordinate)}
      />
      {rider && <Marker coordinate={rider} title="Rider" pinColor={blue} />}
    </MapView>
  )
}
