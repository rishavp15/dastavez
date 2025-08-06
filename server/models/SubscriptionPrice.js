import mongoose from 'mongoose';

const subscriptionPriceSchema = new mongoose.Schema({
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

const SubscriptionPrice = mongoose.model('SubscriptionPrice', subscriptionPriceSchema);

export default SubscriptionPrice; 