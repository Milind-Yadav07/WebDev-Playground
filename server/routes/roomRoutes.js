import { Router } from 'express';
import {
    createRoom,
    getRoom,
    toggleRoomLock,
    deleteRoom,
    getMyRooms
} from '../controllers/roomController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/', authenticateToken, createRoom);
router.get('/my-rooms/:adminId', authenticateToken, getMyRooms);
router.get('/:id', getRoom);
router.patch('/:id/lock', authenticateToken, toggleRoomLock);
router.delete('/:id', authenticateToken, deleteRoom);

export default router;
