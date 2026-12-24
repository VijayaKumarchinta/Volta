import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  addCartItem,
  cartItemCount,
  cartSubtotal,
  removeCartItem,
  updateCartItemQuantity,
} from '../lib/cartHelpers.js'
import { loadCart, saveCart } from '../lib/cartStorage.js'

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadCart)
  const loaded = useRef(false)

  // Persist on every change after the first render; restoring the cart is not a change.
  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true
      return
    }
    saveCart(items)
  }, [items])

  const addToCart = useCallback((product, config = {}) => {
    setItems((current) => addCartItem(current, product, config))
  }, [])
  const removeFromCart = useCallback((lineId) => {
    setItems((current) => removeCartItem(current, lineId))
  }, [])
  const updateQuantity = useCallback((lineId, quantity) => {
    setItems((current) => updateCartItemQuantity(current, lineId, quantity))
  }, [])
  const increaseQuantity = useCallback((lineId) => {
    setItems((current) => {
      const entry = current.find((item) => item.id === lineId)
      return entry ? updateCartItemQuantity(current, lineId, entry.quantity + 1) : current
    })
  }, [])
  const decreaseQuantity = useCallback((lineId) => {
    setItems((current) => {
      const entry = current.find((item) => item.id === lineId)
      // Quantity 1 is the floor; dropping the last unit is the remove action.
      return entry && entry.quantity > 1 ? updateCartItemQuantity(current, lineId, entry.quantity - 1) : current
    })
  }, [])
  const clearCart = useCallback(() => setItems([]), [])

  const value = useMemo(() => {
    const count = cartItemCount(items)
    return {
      items,
      itemCount: count,
      addToCart,
      removeFromCart,
      updateQuantity,
      increaseQuantity,
      decreaseQuantity,
      clearCart,
      getCartCount: () => count,
      getCartSubtotal: () => cartSubtotal(items),
    }
  }, [items, addToCart, removeFromCart, updateQuantity, increaseQuantity, decreaseQuantity, clearCart])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside CartProvider')
  return context
}